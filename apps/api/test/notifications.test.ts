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
const inDays = (n: number) => new Date(Date.now() + 330 * 60_000 + n * 86_400_000).toISOString().slice(0, 10);

async function setup() {
  const org = await makeAgency('Agency', { plan: 'individual', planEndsAt: new Date(Date.now() + 30 * 86_400_000) });
  const owner = (await personIn(app, org.id, 'owner', 1)).agent;
  const sales = (await personIn(app, org.id, 'sales', 3)).agent;
  const other = (await personIn(app, org.id, 'sales', 7)).agent;
  const accounts = (await personIn(app, org.id, 'accounts', 5)).agent;
  const dest = await post(owner, '/api/catalogue/destinations', { name: 'Sikkim' });
  const hotel = await post(owner, '/api/catalogue/hotels', { name: 'Hotel H', destination_id: dest.id, room_types: [{ name: 'Deluxe', cp_paise: 400000 }] });
  const trip = {
    title: 'Sikkim 2N', customer_name: 'Asha Rao', destination_id: dest.id, start_date: inDays(30), nights: 2, adults: 2, markup_percent: 0, gst_percent: 0,
    days: [{ title: 'Arrive', stay_point: 'Gangtok' }, { title: 'Local', stay_point: 'Gangtok' }, { title: 'Depart' }],
    options: [{ name: '3 star', stays: [1, 2].map((day) => ({ day, hotel_id: hotel.id, room_name: 'Deluxe', meal_plan: 'cp' })) }],
  };
  const shared = async (maker: Agent) => {
    const it = await post(maker, '/api/itineraries', trip);
    const token = (await maker.post(`/api/itineraries/${it.id}/share`)).body.data.token as string;
    return { it, token };
  };
  return { owner, sales, other, accounts, shared };
}
const feed = async (a: Agent) => (await a.get('/api/notifications').expect(200)).body.data as { items: { key: string; kind: string; tone: string; title: string; body: string; link: string; read: boolean }[]; unread: number };

describe('notifications', () => {
  it('is empty when nothing needs attention, and needs a login', async () => {
    const { owner } = await setup();
    expect(await feed(owner)).toEqual({ items: [], unread: 0 });
    await request(app).get('/api/notifications').expect(401);
  });

  it('tells the agent when a customer approves or asks for changes', async () => {
    const { owner, sales, shared } = await setup();
    const a = await shared(sales);
    const b = await shared(sales);
    await request(app).post(`/api/share/${a.token}/respond`).send({ action: 'approved', option_name: '3 star' }).expect(200);
    await request(app).post(`/api/share/${b.token}/respond`).send({ action: 'changes_requested', message: 'Add a day in Pelling' }).expect(200);
    const f = await feed(sales);
    expect(f.unread).toBe(2);
    const approved = f.items.find((i) => i.kind === 'itinerary_approved')!;
    expect(approved).toMatchObject({ tone: 'good', title: 'Asha Rao approved AGE-IT-00001', link: `/itineraries/${a.it.id}` });
    expect(f.items.find((i) => i.kind === 'itinerary_changes')).toMatchObject({ tone: 'warn', body: 'Add a day in Pelling', link: `/itineraries/${b.it.id}` });
    expect((await feed(owner)).items).toHaveLength(2);
  });

  it('a salesperson sees only the answers on their own itineraries', async () => {
    const { sales, other, shared } = await setup();
    const a = await shared(sales);
    await request(app).post(`/api/share/${a.token}/respond`).send({ action: 'approved', option_name: '3 star' }).expect(200);
    expect((await feed(other)).items).toEqual([]);
  });

  it('marks one or all as read, and the same event does not come back as new', async () => {
    const { sales, shared } = await setup();
    const a = await shared(sales);
    const b = await shared(sales);
    await request(app).post(`/api/share/${a.token}/respond`).send({ action: 'approved', option_name: '3 star' }).expect(200);
    await request(app).post(`/api/share/${b.token}/respond`).send({ action: 'changes_requested', message: 'Cheaper please' }).expect(200);
    const before = await feed(sales);
    const one = (await sales.post('/api/notifications/read').send({ keys: [before.items[0]!.key] }).expect(200)).body.data;
    expect(one.unread).toBe(1);
    const all = (await sales.post('/api/notifications/read').send({ all: true }).expect(200)).body.data;
    expect(all.unread).toBe(0);
    expect(all.items.every((i: { read: boolean }) => i.read)).toBe(true);
    await sales.post('/api/notifications/read').send({}).expect(400);
  });

  it('reading is per person: another team member still sees it as new', async () => {
    const { owner, sales, shared } = await setup();
    const a = await shared(sales);
    await request(app).post(`/api/share/${a.token}/respond`).send({ action: 'approved', option_name: '3 star' }).expect(200);
    await sales.post('/api/notifications/read').send({ all: true }).expect(200);
    expect((await feed(owner)).unread).toBe(1);
  });

  it('warns about payments that are late or due within three days, worst first', async () => {
    const { owner, accounts, sales, shared } = await setup();
    const mk = async () => {
      const { it, token } = await shared(sales);
      await request(app).post(`/api/share/${token}/respond`).send({ action: 'approved', option_name: '3 star' }).expect(200);
      return (await owner.post('/api/bookings').send({ itinerary_id: it.id }).expect(201)).body.data;
    };
    const late = await mk();
    const soon = await mk();
    const far = await mk();
    const plan = (id: string, due: string) => owner.put(`/api/bookings/${id}`).send({ schedule: [{ label: 'All', due_date: due, amount_paise: 800000 }] }).expect(200);
    await plan(late.id, inDays(-2));
    await plan(soon.id, inDays(2));
    await plan(far.id, inDays(10));
    const f = await feed(accounts);
    const pay = f.items.filter((i) => i.kind.startsWith('payment'));
    expect(pay.map((i) => i.kind)).toEqual(['payment_overdue', 'payment_due']);
    expect(pay[0]).toMatchObject({ tone: 'danger', link: `/bookings/${late.id}` });
    expect(pay[0]!.body).toContain('₹8,000');
    expect(pay[1]).toMatchObject({ tone: 'warn', title: 'Payment due in 2 days: AGE-BK-00002' });
    expect(f.items[0]!.tone).toBe('danger');
    // Paying it off clears the warning.
    await owner.post(`/api/bookings/${late.id}/payments`).send({ amount_paise: 800000, paid_on: inDays(0), mode: 'cash' }).expect(201);
    expect((await feed(accounts)).items.filter((i) => i.kind === 'payment_overdue')).toEqual([]);
  });

  it('follows the role: accounts see approvals (they can read itineraries) but never lead follow-ups', async () => {
    const { accounts, sales, shared } = await setup();
    const a = await shared(sales);
    await request(app).post(`/api/share/${a.token}/respond`).send({ action: 'approved', option_name: '3 star' }).expect(200);
    expect((await feed(accounts)).items.map((i) => i.kind)).toEqual(['itinerary_approved']);
  });
});
