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
const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const inDays = (n: number) => new Date(Date.now() + 330 * 60_000 + n * 86_400_000).toISOString().slice(0, 10);

async function setup() {
  const org = await makeAgency('Agency', { plan: 'individual', planEndsAt: new Date(Date.now() + 30 * 86_400_000) });
  const owner = (await personIn(app, org.id, 'owner', 1)).agent;
  const sales = (await personIn(app, org.id, 'sales', 3)).agent;
  const other = (await personIn(app, org.id, 'sales', 7)).agent;
  const accounts = (await personIn(app, org.id, 'accounts', 5)).agent;
  const dest = await post(owner, '/api/catalogue/destinations', { name: 'Sikkim' });
  const hotel = await post(owner, '/api/catalogue/hotels', { name: 'Hotel H', destination_id: dest.id, room_types: [{ name: 'Deluxe', cp_paise: 400000 }] });
  const trip = (over: object = {}) => ({
    title: 'Sikkim 2N', customer_name: 'Asha Rao', customer_phone: '+919811100001', destination_id: dest.id, start_date: inDays(30), nights: 2, adults: 2,
    days: [{ title: 'Arrive', stay_point: 'Gangtok' }, { title: 'Local', stay_point: 'Gangtok' }, { title: 'Depart' }],
    options: [{ name: '3 star', stays: [1, 2].map((day) => ({ day, hotel_id: hotel.id, room_name: 'Deluxe', meal_plan: 'cp' })) }],
    markup_percent: 0, gst_percent: 0, ...over,
  });
  /** An itinerary made by `maker`, shared and approved by the customer. */
  const approved = async (maker: Agent = sales, over: object = {}) => {
    const it = await post(maker, '/api/itineraries', trip(over));
    const token = (await maker.post(`/api/itineraries/${it.id}/share`)).body.data.token as string;
    await request(app).post(`/api/share/${token}/respond`).send({ action: 'approved', option_name: '3 star' }).expect(200);
    return it as { id: string };
  };
  const draft = async () => post(sales, '/api/itineraries', trip());
  return { owner, sales, other, accounts, approved, draft, trip };
}
const book = async (a: Agent, id: string) => {
  const r = await a.post('/api/bookings').send({ itinerary_id: id });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data;
};
const pay = (a: Agent, id: string, over: object = {}) =>
  a.post(`/api/bookings/${id}/payments`).send({ amount_paise: 100000, paid_on: today(), mode: 'upi', reference: 'UTR1', ...over });

describe('creating a booking', () => {
  it('copies an approved itinerary, numbers it AGE-BK-00001 and plans the payments', async () => {
    const { owner, approved } = await setup();
    const it = await approved();
    const b = await book(owner, it.id);
    expect(b).toMatchObject({
      code: 'AGE-BK-00001', status: 'confirmed', itinerary_code: 'AGE-IT-00001', customer_name: 'Asha Rao', destination_name: 'Sikkim',
      option_name: '3 star', total_paise: 800000, paid_paise: 0, balance_paise: 800000, payment_status: 'unpaid', overdue: false,
    });
    expect(b.schedule.map((s: { amount_paise: number }) => s.amount_paise)).toEqual([240000, 560000]);
    expect(b.schedule[0].due_date).toBe(today());
    expect(b.next_due_date).toBe(today());
  });

  it('refuses a draft, an unknown itinerary, and a second booking for the same trip', async () => {
    const { owner, approved, draft } = await setup();
    const d = await draft();
    expect((await owner.post('/api/bookings').send({ itinerary_id: d.id })).body.error.code).toBe('NOT_APPROVED');
    await owner.post('/api/bookings').send({ itinerary_id: 'a'.repeat(24) }).expect(404);
    await owner.post('/api/bookings').send({ itinerary_id: 'nope' }).expect(400);
    const it = await approved();
    await book(owner, it.id);
    expect((await owner.post('/api/bookings').send({ itinerary_id: it.id })).body.error.code).toBe('ALREADY_BOOKED');
  });

  it('only owner, admin, operations and accounts may create; sales may not', async () => {
    const { sales, accounts, approved } = await setup();
    const it = await approved();
    await sales.post('/api/bookings').send({ itinerary_id: it.id }).expect(403);
    await book(accounts, it.id);
  });
});

describe('payments', () => {
  it('records payments, tracks the balance and moves the next due date', async () => {
    const { accounts, owner, approved } = await setup();
    const b = await book(owner, (await approved()).id);
    const r1 = (await pay(accounts, b.id, { amount_paise: 240000 }).expect(201)).body.data;
    expect(r1).toMatchObject({ paid_paise: 240000, balance_paise: 560000, payment_status: 'part_paid', next_due_paise: 560000 });
    expect(r1.next_due_date).toBe(inDays(23));
    expect(r1.payments[0]).toMatchObject({ amount_paise: 240000, mode: 'upi', reference: 'UTR1' });
    expect(r1.payments[0].recorded_by_name).toBeTruthy();
    const r2 = (await pay(accounts, b.id, { amount_paise: 560000, mode: 'cash' }).expect(201)).body.data;
    expect(r2).toMatchObject({ payment_status: 'paid', balance_paise: 0, next_due_date: null, overdue: false });
  });

  it('rejects overpaying, future dates, bad modes and zero amounts', async () => {
    const { accounts, owner, approved } = await setup();
    const b = await book(owner, (await approved()).id);
    const over = (await pay(accounts, b.id, { amount_paise: 900000 })).body.error;
    expect(over.code).toBe('OVERPAYMENT');
    expect(over.message).toContain('₹9,000 is more than the balance due. Only ₹8,000 can still be received.');
    await pay(accounts, b.id, { paid_on: inDays(2) }).expect(400);
    await pay(accounts, b.id, { mode: 'bitcoin' }).expect(400);
    await pay(accounts, b.id, { amount_paise: 0 }).expect(400);
    await pay(accounts, b.id, { amount_paise: 1.5 }).expect(400);
  });

  it('two payments at once can never add up to more than the total', async () => {
    const { accounts, owner, approved } = await setup();
    const b = await book(owner, (await approved()).id);
    const results = await Promise.all([pay(accounts, b.id, { amount_paise: 500000 }), pay(accounts, b.id, { amount_paise: 500000 })]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409].sort());
    expect((await accounts.get(`/api/bookings/${b.id}`)).body.data.paid_paise).toBe(500000);
  });

  it('sales cannot record payments; removing one needs delete rights and restores the balance', async () => {
    const { sales, accounts, owner, approved } = await setup();
    const b = await book(owner, (await approved()).id);
    await pay(sales, b.id).expect(403);
    const paid = (await pay(accounts, b.id).expect(201)).body.data;
    const res = await accounts.delete(`/api/bookings/${b.id}/payments/${paid.payments[0].id}`).expect(200);
    expect(res.body.data).toMatchObject({ paid_paise: 0, payment_status: 'unpaid', payments: [] });
    await accounts.delete(`/api/bookings/${b.id}/payments/${paid.payments[0].id}`).expect(404);
  });
});

describe('schedule and total', () => {
  it('lets the schedule be edited but it must add up to the total', async () => {
    const { owner, approved } = await setup();
    const b = await book(owner, (await approved()).id);
    await owner.put(`/api/bookings/${b.id}`).send({ schedule: [{ label: 'All', due_date: null, amount_paise: 1 }] }).expect(400);
    const ok = await owner.put(`/api/bookings/${b.id}`).send({
      schedule: [{ label: 'One', due_date: inDays(1), amount_paise: 300000 }, { label: 'Two', due_date: inDays(10), amount_paise: 500000 }],
    }).expect(200);
    expect(ok.body.data.schedule).toHaveLength(2);
  });

  it('changing the total alone adjusts the last payment; the total cannot drop below what is paid', async () => {
    const { owner, accounts, approved } = await setup();
    const b = await book(owner, (await approved()).id);
    const up = (await owner.put(`/api/bookings/${b.id}`).send({ total_paise: 900000 }).expect(200)).body.data;
    expect(up.total_paise).toBe(900000);
    expect(up.schedule.map((s: { amount_paise: number }) => s.amount_paise)).toEqual([240000, 660000]);
    await pay(accounts, b.id, { amount_paise: 500000 }).expect(201);
    await owner.put(`/api/bookings/${b.id}`).send({ total_paise: 400000 }).expect(400);
  });
});

describe('overdue and filters', () => {
  it('a missed due date makes it overdue and the filters find it', async () => {
    const { owner, approved } = await setup();
    const b1 = await book(owner, (await approved()).id);
    const b2 = await book(owner, (await approved(undefined, { title: 'Second', start_date: inDays(60) })).id);
    await owner.put(`/api/bookings/${b1.id}`).send({
      schedule: [{ label: 'Late', due_date: inDays(-3), amount_paise: 800000 }],
    }).expect(200);
    const one = (await owner.get(`/api/bookings/${b1.id}`)).body.data;
    expect(one).toMatchObject({ overdue: true, next_due_date: inDays(-3) });
    const ids = async (qs: string) => (await owner.get(`/api/bookings?${qs}`).expect(200)).body.data.items.map((i: { id: string }) => i.id);
    expect(await ids('payment=overdue')).toEqual([b1.id]);
    expect(await ids('payment=unpaid')).toHaveLength(2);
    await pay(owner, b2.id, { amount_paise: 100000 }).expect(201);
    expect(await ids('payment=part_paid')).toEqual([b2.id]);
    expect(await ids('payment=paid')).toEqual([]);
    expect(await ids(`from=${inDays(50)}`)).toEqual([b2.id]);
    expect(await ids('q=Second')).toEqual([b2.id]);
    expect(await ids('status=cancelled')).toEqual([]);
  });
});

describe('cancel, complete and visibility', () => {
  it('cancelling needs a reason and locks the booking', async () => {
    const { owner, accounts, approved } = await setup();
    const b = await book(owner, (await approved()).id);
    await owner.post(`/api/bookings/${b.id}/cancel`).send({}).expect(400);
    const c = (await owner.post(`/api/bookings/${b.id}/cancel`).send({ reason: 'Customer changed plans' }).expect(200)).body.data;
    expect(c).toMatchObject({ status: 'cancelled', cancel_reason: 'Customer changed plans', overdue: false, next_due_date: null });
    await pay(accounts, b.id).expect(409);
    await owner.put(`/api/bookings/${b.id}`).send({ notes: 'x' }).expect(409);
    await owner.post(`/api/bookings/${b.id}/cancel`).send({ reason: 'again please' }).expect(409);
  });

  it('a completed booking still takes the remaining payment', async () => {
    const { owner, accounts, approved } = await setup();
    const b = await book(owner, (await approved()).id);
    await owner.post(`/api/bookings/${b.id}/complete`).expect(200);
    await owner.post(`/api/bookings/${b.id}/complete`).expect(409);
    await pay(accounts, b.id).expect(201);
  });

  it('sales see only bookings of their own itineraries; nobody sees another agency', async () => {
    const { owner, sales, other, approved } = await setup();
    const mine = await book(owner, (await approved(sales)).id);
    const theirs = await book(owner, (await approved(other)).id);
    const list = (await sales.get('/api/bookings').expect(200)).body.data;
    expect(list.items.map((i: { id: string }) => i.id)).toEqual([mine.id]);
    await sales.get(`/api/bookings/${theirs.id}`).expect(404);
    expect((await owner.get('/api/bookings').expect(200)).body.data.total).toBe(2);

    const org2 = await makeAgency('Other agency');
    const stranger = (await personIn(app, org2.id, 'owner', 99)).agent;
    await stranger.get(`/api/bookings/${mine.id}`).expect(404);
    expect((await stranger.get('/api/bookings')).body.data.total).toBe(0);
    await request(app).get('/api/bookings').expect(401);
  });
});
