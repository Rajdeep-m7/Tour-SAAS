import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '@/app';
import { makeAgency, personIn, wipeAll } from './factories';

const app = createApp();
beforeEach(wipeAll);
type Agent = request.Agent;

const post = async (a: Agent, url: string, body: object) => {
  const r = await a.post(url).send(body);
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data;
};
const ist = (n = 0) => new Date(Date.now() + 330 * 60_000 + n * 86_400_000).toISOString().slice(0, 10);

async function setup() {
  const org = await makeAgency('Agency', { plan: 'individual', planEndsAt: new Date(Date.now() + 30 * 86_400_000) });
  const owner = (await personIn(app, org.id, 'owner', 1)).agent;
  const sales = (await personIn(app, org.id, 'sales', 3)).agent;
  const other = (await personIn(app, org.id, 'sales', 7)).agent;
  const dest = await post(owner, '/api/catalogue/destinations', { name: 'Sikkim' });
  const hotel = await post(owner, '/api/catalogue/hotels', { name: 'Hotel H', destination_id: dest.id, room_types: [{ name: 'Deluxe', cp_paise: 400000 }] });
  const trip = (start: string | null, title: string) => ({
    title, customer_name: 'Asha Rao', destination_id: dest.id, start_date: start, nights: 2, adults: 2, markup_percent: 0, gst_percent: 0,
    days: [{ title: 'Arrive', stay_point: 'Gangtok' }, { title: 'Local', stay_point: 'Gangtok' }, { title: 'Depart' }],
    options: [{ name: '3 star', stays: [1, 2].map((day) => ({ day, hotel_id: hotel.id, room_name: 'Deluxe', meal_plan: 'cp' })) }],
  });
  /** Approved and booked (total ₹8,000). */
  const booked = async (maker: Agent, start: string | null, title: string) => {
    const it = await post(maker, '/api/itineraries', trip(start, title));
    const token = (await maker.post(`/api/itineraries/${it.id}/share`)).body.data.token as string;
    await request(app).post(`/api/share/${token}/respond`).send({ action: 'approved', option_name: '3 star' }).expect(200);
    return post(owner, '/api/bookings', { itinerary_id: it.id });
  };
  return { owner, sales, other, post: (a: Agent, u: string, b: object) => post(a, u, b), booked, trip, dest };
}
const dash = async (a: Agent) => (await a.get('/api/dashboard').expect(200)).body.data;

describe('dashboard', () => {
  it('needs a login and is all zeros for an empty agency', async () => {
    const { owner } = await setup();
    await request(app).get('/api/dashboard').expect(401);
    const d = await dash(owner);
    expect(d.itineraries).toEqual({ total: 0, by_status: { draft: 0, shared: 0, changes_requested: 0, approved: 0 } });
    expect(d.bookings).toMatchObject({ confirmed: 0, booked_paise: 0, collected_paise: 0, pending_paise: 0, overdue_count: 0 });
    expect(d.upcoming_tours).toEqual([]);
    expect(d.leads.follow_ups_today).toBe(0);
  });

  it('counts itineraries by status and adds up the money', async () => {
    const { owner, sales, post: p, trip, booked } = await setup();
    await p(sales, '/api/itineraries', trip(ist(40), 'Just a draft'));
    const b1 = await booked(sales, ist(10), 'Soon');
    await booked(sales, ist(60), 'Later');
    await owner.post(`/api/bookings/${b1.id}/payments`).send({ amount_paise: 300000, paid_on: ist(), mode: 'upi' }).expect(201);
    const d = await dash(owner);
    expect(d.itineraries).toEqual({ total: 3, by_status: { draft: 1, shared: 0, changes_requested: 0, approved: 2 } });
    expect(d.bookings).toMatchObject({
      confirmed: 2, cancelled: 0, booked_paise: 1600000, collected_paise: 300000, pending_paise: 1300000, collected_this_month_paise: 300000,
    });
  });

  it('lists only trips starting in the next 30 days, soonest first, with the balance', async () => {
    const { owner, booked } = await setup();
    await booked(owner, ist(20), 'Second');
    await booked(owner, ist(5), 'First');
    await booked(owner, ist(45), 'Too far');
    const t = (await dash(owner)).upcoming_tours;
    expect(t.map((x: { title: string }) => x.title)).toEqual(['First', 'Second']);
    expect(t[0]).toMatchObject({ days_to_go: 5, balance_paise: 800000, destination_name: 'Sikkim' });
  });

  it('counts overdue payments and the amount they hold up; cancelled bookings drop out', async () => {
    const { owner, booked } = await setup();
    const a = await booked(owner, ist(30), 'Late');
    const c = await booked(owner, ist(30), 'Cancelled');
    await owner.put(`/api/bookings/${a.id}`).send({ schedule: [{ label: 'All', due_date: ist(-2), amount_paise: 800000 }] }).expect(200);
    await owner.put(`/api/bookings/${c.id}`).send({ schedule: [{ label: 'All', due_date: ist(-2), amount_paise: 800000 }] }).expect(200);
    await owner.post(`/api/bookings/${c.id}/cancel`).send({ reason: 'Changed plans' }).expect(200);
    const d = await dash(owner);
    expect(d.bookings).toMatchObject({ confirmed: 1, cancelled: 1, overdue_count: 1, overdue_paise: 800000, booked_paise: 800000 });
  });

  it('salespeople see only their own numbers', async () => {
    const { owner, sales, other, booked } = await setup();
    await booked(sales, ist(7), 'Mine');
    await booked(other, ist(8), 'Theirs');
    const mine = await dash(sales);
    expect(mine.itineraries.total).toBe(1);
    expect(mine.bookings.confirmed).toBe(1);
    expect(mine.upcoming_tours.map((x: { title: string }) => x.title)).toEqual(['Mine']);
    expect((await dash(owner)).bookings.confirmed).toBe(2);
  });

  it('leaves out the parts a role may not read', async () => {
    const org = await makeAgency('Agency B');
    const accounts = (await personIn(app, org.id, 'accounts', 51)).agent;
    const d = await dash(accounts);
    expect(d.leads).toBeNull();
    expect(d.bookings).not.toBeNull();
    expect(d.itineraries).not.toBeNull();
  });
});
