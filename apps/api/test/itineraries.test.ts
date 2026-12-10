import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '@/app';
import { OrganizationModel } from '@/modules/organizations/infrastructure/organization.schema';
import { makeAgency, personIn, wipeAll } from './factories';

const app = createApp();
beforeEach(wipeAll);
type Agent = request.Agent;

const post = async (a: Agent, url: string, body: object) => {
  const r = await a.post(url).send(body);
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data;
};

/** An agency with a small catalogue: Sikkim, one hotel, one vehicle, one priced route, one activity. */
async function setup(plan: 'free' | 'individual' = 'individual', base = 0) {
  const org = await makeAgency('Agency', { plan, planEndsAt: plan === 'free' ? null : new Date(Date.now() + 30 * 86_400_000) });
  const owner = (await personIn(app, org.id, 'owner', 1 + base)).agent;
  const sales = (await personIn(app, org.id, 'sales', 3 + base)).agent;
  const sales2 = (await personIn(app, org.id, 'sales', 7 + base)).agent;
  const accounts = (await personIn(app, org.id, 'accounts', 5 + base)).agent;
  const dest = await post(owner, '/api/catalogue/destinations', { name: 'Sikkim', peak_markup_percent: 20, peak_seasons: [{ from: '12-20', to: '01-05' }] });
  const hotel = await post(owner, '/api/catalogue/hotels', { name: 'Hotel H', destination_id: dest.id, room_types: [{ name: 'Deluxe', cp_paise: 400000 }] });
  const vehicle = await post(owner, '/api/catalogue/vehicles', { name: 'Sedan' });
  const route = await post(owner, '/api/catalogue/routes', { destination_id: dest.id, from_point: 'NJP', to_point: 'Gangtok', prices: [{ vehicle_id: vehicle.id, price_paise: 350000 }] });
  const activity = await post(owner, '/api/catalogue/activities', { name: 'Yak safari', destination_id: dest.id, price_per_person_paise: 80000 });
  const trip = (over: object = {}) => ({
    title: 'Sikkim 2N', customer_name: 'Asha Rao', customer_phone: '+919811100001', destination_id: dest.id, start_date: '2027-02-10', nights: 2, adults: 2,
    vehicle_id: vehicle.id, markup_percent: 10, gst_percent: 5,
    days: [
      { title: 'Arrive', stay_point: 'Gangtok', route_ids: [route.id], activity_ids: [] },
      { title: 'Local', stay_point: 'Gangtok', activity_ids: [activity.id] },
      { title: 'Depart' },
    ],
    options: [{ name: '3 star', stays: [1, 2].map((day) => ({ day, hotel_id: hotel.id, room_name: 'Deluxe', meal_plan: 'cp' })) }],
    ...over,
  });
  return { org, owner, sales, sales2, accounts, dest, hotel, vehicle, route, activity, trip };
}

describe('creating', () => {
  it('saves a trip, numbers it AGE-IT-00001, and prices it on the server', async () => {
    const { owner, trip } = await setup();
    const res = await owner.post('/api/itineraries').send(trip()).expect(201);
    const it = res.body.data;
    expect(it).toMatchObject({ code: 'AGE-IT-00001', status: 'draft', destination_name: 'Sikkim', nights: 2, rooms: 1 });
    expect(it.quote.options[0]).toMatchObject({ hotel_paise: 800000, transport_paise: 350000, activities_paise: 160000, base_paise: 1310000, total_paise: 1513050, warnings: [] });
    const second = await owner.post('/api/itineraries').send(trip({ title: 'Another' })).expect(201);
    expect(second.body.data.code).toBe('AGE-IT-00002');
  });

  it('ignores any price sent by the client', async () => {
    const { owner, trip } = await setup();
    await owner.post('/api/itineraries').send({ ...trip(), total_paise: 1, quote: { options: [] } }).expect(201);
  });

  it.each([
    ['no title', { title: '' }],
    ['zero adults', { adults: 0 }],
    ['a bad date', { start_date: '10-02-2027' }],
    ['a stay on a day that does not exist', { options: [{ name: 'A', stays: [{ day: 9, hotel_id: 'a'.repeat(24), room_name: 'x', meal_plan: 'cp' }] }] }],
    ['five options', { options: Array.from({ length: 5 }, (_, i) => ({ name: `O${i}`, stays: [] })) }],
  ])('refuses %s', async (_l, over) => {
    const { owner, trip } = await setup();
    await owner.post('/api/itineraries').send(trip(over)).expect(400);
  });

  it('refuses catalogue items from another agency or that do not exist', async () => {
    const { owner, trip } = await setup();
    const other = await setup('individual', 20);
    const t = trip();
    for (const bad of [
      { destination_id: other.dest.id },
      { vehicle_id: other.vehicle.id },
      { days: [{ route_ids: [other.route.id] }, {}, {}] },
      { days: [{ activity_ids: [other.activity.id] }, {}, {}] },
      { options: [{ name: 'A', stays: [{ day: 1, hotel_id: other.hotel.id, room_name: 'Deluxe', meal_plan: 'cp' }] }] },
    ]) {
      const res = await owner.post('/api/itineraries').send({ ...t, ...bad });
      expect(res.status, JSON.stringify(bad)).toBe(400);
      expect(res.body.error.code).toBe('INVALID_REFERENCE');
    }
  });

  it('can be linked to a lead the person may see, not one from elsewhere', async () => {
    const { owner, sales, sales2, trip } = await setup();
    const lead = await post(sales, '/api/leads', { customer: { name: 'Asha Rao', phone: '9811100001' }, destination: 'Sikkim', nights: 3 });
    await sales.post('/api/itineraries').send(trip({ lead_id: lead.id })).expect(201);
    await owner.post('/api/itineraries').send(trip({ lead_id: lead.id })).expect(201);
    expect((await sales2.post('/api/itineraries').send(trip({ lead_id: lead.id }))).status).toBe(400);
    await owner.post('/api/itineraries').send(trip({ lead_id: '507f1f77bcf86cd799439011' })).expect(400);
  });
});

describe('plan limit set by hand for one agency', () => {
  const setOverride = (orgId: string, v: number | null) =>
    OrganizationModel.updateOne({ _id: orgId }, { $set: { 'limit_overrides.itineraries_per_month': v } });

  it('a lower number stops the agency sooner, a higher one lets it go further, 0 means unlimited', async () => {
    const { org, owner, trip } = await setup('free');
    await setOverride(org.id, 2);
    for (let i = 0; i < 2; i++) await owner.post('/api/itineraries').send(trip({ title: `Trip ${i}` })).expect(201);
    const stopped = await owner.post('/api/itineraries').send(trip());
    expect(stopped.status).toBe(403);
    expect(stopped.body.error.message).toContain('2 itineraries');

    await setOverride(org.id, 4);
    await owner.post('/api/itineraries').send(trip()).expect(201);
    await owner.post('/api/itineraries').send(trip()).expect(201);
    await owner.post('/api/itineraries').send(trip()).expect(403);

    await setOverride(org.id, 0);
    for (let i = 0; i < 3; i++) await owner.post('/api/itineraries').send(trip()).expect(201);

    await setOverride(org.id, null); // back to Free: 5 a month, and 7 already made
    await owner.post('/api/itineraries').send(trip()).expect(403);
  });

  it('does not leak to another agency', async () => {
    const a = await setup('free');
    const b = await setup('free', 20);
    await setOverride(a.org.id, 1);
    await a.owner.post('/api/itineraries').send(a.trip()).expect(201);
    await a.owner.post('/api/itineraries').send(a.trip()).expect(403);
    for (let i = 0; i < 5; i++) await b.owner.post('/api/itineraries').send(b.trip()).expect(201);
  });
});

describe('plan limit', () => {
  it('Free allows 5 a month, then says so and points at upgrading', async () => {
    const { owner, trip } = await setup('free');
    for (let i = 0; i < 5; i++) await owner.post('/api/itineraries').send(trip({ title: `Trip ${i}` })).expect(201);
    const res = await owner.post('/api/itineraries').send(trip());
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PLAN_LIMIT');
    expect(res.body.error.message).toContain('5 itineraries');
    await owner.get('/api/itineraries').expect(200); // reading still works
  });

  it('is counted per agency', async () => {
    const a = await setup('free');
    const b = await setup('free', 20);
    for (let i = 0; i < 5; i++) await a.owner.post('/api/itineraries').send(a.trip()).expect(201);
    await b.owner.post('/api/itineraries').send(b.trip()).expect(201);
  });

  it('Individual allows far more', async () => {
    const { owner, trip } = await setup('individual');
    for (let i = 0; i < 6; i++) await owner.post('/api/itineraries').send(trip()).expect(201);
  });
});

describe('reading and editing', () => {
  it('lists newest first with a from-price, and searches', async () => {
    const { owner, trip } = await setup();
    await owner.post('/api/itineraries').send(trip({ title: 'Alpha trip' })).expect(201);
    await owner.post('/api/itineraries').send(trip({ title: 'Beta trip', customer_name: 'Zed Khan' })).expect(201);
    const list = (await owner.get('/api/itineraries').expect(200)).body.data;
    expect(list.items.map((i: { title: string }) => i.title)).toEqual(['Beta trip', 'Alpha trip']);
    expect(list.items[0].from_paise).toBe(1513050);
    expect((await owner.get('/api/itineraries?q=zed').expect(200)).body.data.total).toBe(1);
    expect((await owner.get('/api/itineraries?q=AGE-IT-00001').expect(200)).body.data.total).toBe(1);
    expect((await owner.get('/api/itineraries?q=.*').expect(200)).body.data.total).toBe(0);
    expect((await owner.get('/api/itineraries?status=approved').expect(200)).body.data.total).toBe(0);
  });

  it('a change re-prices; unknown fields and a changed code are refused', async () => {
    const { owner, trip } = await setup();
    const it = (await owner.post('/api/itineraries').send(trip()).expect(201)).body.data;
    const res = await owner.put(`/api/itineraries/${it.id}`).send({ discount_paise: 100000 }).expect(200);
    expect(res.body.data.quote.options[0].total_paise).toBeLessThan(it.quote.options[0].total_paise);
    for (const bad of [{ code: 'X' }, { status: 'approved' }, { org_id: '507f1f77bcf86cd799439011' }, { adults: 0 }]) {
      await owner.put(`/api/itineraries/${it.id}`).send(bad).expect(400);
    }
  });

  it('cutting days below a hotel night is refused', async () => {
    const { owner, trip } = await setup();
    const it = (await owner.post('/api/itineraries').send(trip()).expect(201)).body.data;
    await owner.put(`/api/itineraries/${it.id}`).send({ days: [{ title: 'Only' }] }).expect(400);
  });

  it('prices a draft without saving it', async () => {
    const { owner, trip } = await setup();
    const res = await owner.post('/api/itineraries/price').send(trip()).expect(200);
    expect(res.body.data.options[0].total_paise).toBe(1513050);
    expect((await owner.get('/api/itineraries').expect(200)).body.data.total).toBe(0);
  });

  it('deletes, and an unknown id is a plain 404', async () => {
    const { owner, trip } = await setup();
    const it = (await owner.post('/api/itineraries').send(trip()).expect(201)).body.data;
    await owner.delete(`/api/itineraries/${it.id}`).expect(200);
    await owner.get(`/api/itineraries/${it.id}`).expect(404);
    await owner.get('/api/itineraries/nope').expect(404);
  });
});

describe('who can see what', () => {
  it('sales see and change only their own; owner sees all; accounts only look', async () => {
    const { owner, sales, sales2, accounts, trip } = await setup();
    const mine = (await sales.post('/api/itineraries').send(trip()).expect(201)).body.data;
    await owner.post('/api/itineraries').send(trip()).expect(201);
    expect((await sales.get('/api/itineraries').expect(200)).body.data.total).toBe(1);
    expect((await sales2.get('/api/itineraries').expect(200)).body.data.total).toBe(0);
    expect((await owner.get('/api/itineraries').expect(200)).body.data.total).toBe(2);
    await sales2.get(`/api/itineraries/${mine.id}`).expect(404);
    await sales2.put(`/api/itineraries/${mine.id}`).send({ notes: 'x' }).expect(404);
    await sales.get(`/api/itineraries/${mine.id}`).expect(200);
    await accounts.get('/api/itineraries').expect(200); // accounts may look, not make
    await accounts.post('/api/itineraries').send(trip()).expect(403);
    await accounts.put(`/api/itineraries/${mine.id}`).send({ notes: 'x' }).expect(403);
  });

  it('agencies cannot see each other, and a session is needed', async () => {
    const a = await setup();
    const b = await setup('individual', 20);
    const it = (await a.owner.post('/api/itineraries').send(a.trip()).expect(201)).body.data;
    await b.owner.get(`/api/itineraries/${it.id}`).expect(404);
    await b.owner.delete(`/api/itineraries/${it.id}`).expect(404);
    expect((await b.owner.get('/api/itineraries').expect(200)).body.data.total).toBe(0);
    await request(app).get('/api/itineraries').expect(401);
  });
});

describe('preview (the customer view)', () => {
  it('shows names, dates and totals, and never costs or markup', async () => {
    const { owner, trip } = await setup();
    await owner.put('/api/settings/agency').send({ name: 'Himal Trips', brand_color: '#0F62AB', inclusions: 'Breakfast' });
    const it = (await owner.post('/api/itineraries').send(trip()).expect(201)).body.data;
    const p = (await owner.get(`/api/itineraries/${it.id}/preview`).expect(200)).body.data;
    expect(p).toMatchObject({ code: 'AGE-IT-00001', customer_name: 'Asha Rao', destination_name: 'Sikkim', start_date: '2027-02-10', end_date: '2027-02-12', vehicle: 'Sedan' });
    expect(p.agency).toMatchObject({ name: 'Himal Trips', brand_color: '#0F62AB', inclusions: 'Breakfast' });
    expect(p.days).toHaveLength(3);
    expect(p.days[0]).toMatchObject({ day: 1, date: '2027-02-10', transfers: ['NJP to Gangtok'] });
    expect(p.days[1].activities[0].name).toBe('Yak safari');
    // The two nights in the same room are one line of two nights.
    expect(p.options[0].hotels).toEqual([expect.objectContaining({ hotel_name: 'Hotel H', room_name: 'Deluxe', meal_plan: 'With breakfast', first_night: 1, nights: 2 })]);
    expect(p.options[0].total_paise).toBe(1513050);
    const text = JSON.stringify(p);
    for (const secret of ['markup', 'hotel_paise', 'bank', 'account_number', 'ifsc']) expect(text).not.toContain(secret);
  });

  it('follows the same access rules as the itinerary itself', async () => {
    const { owner, sales, sales2, trip } = await setup();
    const it = (await sales.post('/api/itineraries').send(trip()).expect(201)).body.data;
    await sales.get(`/api/itineraries/${it.id}/preview`).expect(200);
    await sales2.get(`/api/itineraries/${it.id}/preview`).expect(404);
    await owner.get(`/api/itineraries/${it.id}/preview`).expect(200);
    await request(app).get(`/api/itineraries/${it.id}/preview`).expect(401);
  });
});
