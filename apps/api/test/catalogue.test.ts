import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '@/app';
import { makeAgency, personIn, wipeAll } from './factories';

const app = createApp();
beforeEach(wipeAll);

type Agent = request.Agent;
const ROOM = { name: 'Deluxe', cp_paise: 350000 };

async function setup() {
  const org = await makeAgency('Agency');
  const owner = await personIn(app, org.id, 'owner', 1);
  const sales = await personIn(app, org.id, 'sales', 3);
  const ops = await personIn(app, org.id, 'operations', 4);
  const accounts = await personIn(app, org.id, 'accounts', 5);
  return { org, owner: owner.agent, sales: sales.agent, ops: ops.agent, accounts: accounts.agent };
}

const make = async (agent: Agent, path: string, body: object) => {
  const res = await agent.post(`/api/catalogue/${path}`).send(body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.data;
};
const destination = (agent: Agent, name = 'Sikkim') => make(agent, 'destinations', { name });

describe('destinations', () => {
  it('creates with sensible defaults and lists by name', async () => {
    const { owner } = await setup();
    const d = await make(owner, 'destinations', { name: 'Sikkim', stay_points: ['Gangtok', 'Pelling'], sights: ['Tsomgo Lake'], peak_markup_percent: 20, peak_seasons: [{ from: '04-15', to: '06-15' }] });
    expect(d).toMatchObject({ name: 'Sikkim', is_active: true, region: '', stay_points: ['Gangtok', 'Pelling'], peak_markup_percent: 20 });
    await destination(owner, 'Darjeeling');
    const list = await owner.get('/api/catalogue/destinations').expect(200);
    expect(list.body.data.items.map((x: { name: string }) => x.name)).toEqual(['Darjeeling', 'Sikkim']);
    expect(list.body.data.total).toBe(2);
  });

  it('accepts a peak season that crosses the new year, refuses malformed dates', async () => {
    const { owner } = await setup();
    await make(owner, 'destinations', { name: 'Goa', peak_seasons: [{ from: '12-20', to: '01-05' }] });
    for (const bad of [{ from: '13-01', to: '01-05' }, { from: '02-30x', to: '03-01' }, { from: '2-1', to: '3-1' }]) {
      await owner.post('/api/catalogue/destinations').send({ name: 'Bad', peak_seasons: [bad] }).expect(400);
    }
  });

  it('refuses a duplicate name, but the same name is fine in another agency', async () => {
    const { owner } = await setup();
    await destination(owner);
    const dup = await owner.post('/api/catalogue/destinations').send({ name: 'Sikkim' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('ALREADY_EXISTS');
    const other = await personIn(app, (await makeAgency('Other')).id, 'owner', 90);
    await destination(other.agent);
  });

  it('edits only the fields sent, and refuses unknown fields, a bad markup and a duplicate rename', async () => {
    const { owner } = await setup();
    const d = await make(owner, 'destinations', { name: 'Sikkim', region: 'East India' });
    await destination(owner, 'Darjeeling');
    const res = await owner.put(`/api/catalogue/destinations/${d.id}`).send({ best_time: 'Mar to Jun' }).expect(200);
    expect(res.body.data).toMatchObject({ name: 'Sikkim', region: 'East India', best_time: 'Mar to Jun' });
    for (const body of [{ org_id: '507f1f77bcf86cd799439011' }, { peak_markup_percent: 500 }, { name: 'A' }, { cover_image_url: 'javascript:alert(1)' }]) {
      await owner.put(`/api/catalogue/destinations/${d.id}`).send(body).expect(400);
    }
    await owner.put(`/api/catalogue/destinations/${d.id}`).send({ name: 'Darjeeling' }).expect(409);
  });

  it('can be hidden, which removes it from the active list only', async () => {
    const { owner } = await setup();
    const d = await destination(owner);
    await destination(owner, 'Goa');
    await owner.put(`/api/catalogue/destinations/${d.id}`).send({ is_active: false }).expect(200);
    const active = await owner.get('/api/catalogue/destinations?active=true').expect(200);
    expect(active.body.data.items.map((x: { name: string }) => x.name)).toEqual(['Goa']);
    const hidden = await owner.get('/api/catalogue/destinations?active=false').expect(200);
    expect(hidden.body.data.items.map((x: { name: string }) => x.name)).toEqual(['Sikkim']);
  });

  it('searches by name and region, and search text is not a pattern', async () => {
    const { owner } = await setup();
    await make(owner, 'destinations', { name: 'Sikkim', region: 'East India' });
    await make(owner, 'destinations', { name: 'Kerala', region: 'South India' });
    const ids = async (q: string) => (await owner.get(`/api/catalogue/destinations?q=${encodeURIComponent(q)}`).expect(200)).body.data.items.map((x: { name: string }) => x.name);
    expect(await ids('sik')).toEqual(['Sikkim']);
    expect(await ids('south')).toEqual(['Kerala']);
    expect(await ids('.*')).toEqual([]);
  });

  it('an unknown or malformed id is a plain 404', async () => {
    const { owner } = await setup();
    await owner.get('/api/catalogue/destinations/507f1f77bcf86cd799439011').expect(404);
    await owner.get('/api/catalogue/destinations/nope').expect(404);
    await owner.put('/api/catalogue/destinations/nope').send({ region: 'x' }).expect(404);
    await owner.delete('/api/catalogue/destinations/nope').expect(404);
  });
});

describe('hotels', () => {
  it('belong to one of your destinations and show its name', async () => {
    const { owner } = await setup();
    const d = await destination(owner);
    const h = await make(owner, 'hotels', { name: 'Hotel Himalaya', destination_id: d.id, stay_point: 'Gangtok', star: 4, room_types: [{ ...ROOM, extra_adult_paise: 90000 }] });
    expect(h).toMatchObject({ name: 'Hotel Himalaya', destination_name: 'Sikkim', star: 4, stay_point: 'Gangtok' });
    expect(h.room_types[0]).toMatchObject({ name: 'Deluxe', cp_paise: 350000, ep_paise: null, extra_adult_paise: 90000, max_occupancy: 3 });
  });

  it('cannot use a destination that does not exist or belongs to another agency', async () => {
    const { owner } = await setup();
    const other = await personIn(app, (await makeAgency('Other')).id, 'owner', 90);
    const theirs = await destination(other.agent);
    for (const destination_id of [theirs.id, '507f1f77bcf86cd799439011']) {
      const res = await owner.post('/api/catalogue/hotels').send({ name: 'Hotel X', destination_id });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_REFERENCE');
    }
    const mine = await destination(owner);
    const hotel = await make(owner, 'hotels', { name: 'Hotel X', destination_id: mine.id });
    await owner.put(`/api/catalogue/hotels/${hotel.id}`).send({ destination_id: theirs.id }).expect(400);
  });

  it.each([
    ['a room with no price at all', { room_types: [{ name: 'Standard' }] }],
    ['a negative price', { room_types: [{ name: 'Standard', cp_paise: -1 }] }],
    ['a price with paise fractions', { room_types: [{ name: 'Standard', cp_paise: 1000.5 }] }],
    ['a star rating of 6', { star: 6 }],
    ['a nameless room', { room_types: [{ name: '', cp_paise: 100 }] }],
  ])('refuses %s', async (_l, extra) => {
    const { owner } = await setup();
    const d = await destination(owner);
    await owner.post('/api/catalogue/hotels').send({ name: 'Hotel X', destination_id: d.id, ...extra }).expect(400);
  });

  it('filters by destination and by search, and updates room types', async () => {
    const { owner } = await setup();
    const sikkim = await destination(owner);
    const goa = await destination(owner, 'Goa');
    const a = await make(owner, 'hotels', { name: 'Gangtok Grand', destination_id: sikkim.id, stay_point: 'Gangtok' });
    await make(owner, 'hotels', { name: 'Beach Resort', destination_id: goa.id });
    const bySikkim = await owner.get(`/api/catalogue/hotels?destination_id=${sikkim.id}`).expect(200);
    expect(bySikkim.body.data.items.map((x: { name: string }) => x.name)).toEqual(['Gangtok Grand']);
    expect((await owner.get('/api/catalogue/hotels?q=gangtok').expect(200)).body.data.total).toBe(1);
    const upd = await owner.put(`/api/catalogue/hotels/${a.id}`).send({ room_types: [{ name: 'Suite', ap_paise: 900000 }, { name: 'Standard', ep_paise: 200000 }] }).expect(200);
    expect(upd.body.data.room_types.map((r: { name: string }) => r.name)).toEqual(['Suite', 'Standard']);
  });
});

describe('vehicles', () => {
  it('are created with defaults and kept unique by name', async () => {
    const { owner } = await setup();
    const v = await make(owner, 'vehicles', { name: 'Innova', kind: 'suv', capacity: 6 });
    expect(v).toMatchObject({ name: 'Innova', kind: 'suv', capacity: 6, ac: true });
    await owner.post('/api/catalogue/vehicles').send({ name: 'Innova' }).expect(409);
    for (const bad of [{ name: 'X1', capacity: 0 }, { name: 'X2', capacity: 100 }, { name: 'X3', kind: 'spaceship' }]) {
      await owner.post('/api/catalogue/vehicles').send(bad).expect(400);
    }
  });
});

describe('routes', () => {
  it('are priced per vehicle, showing destination and vehicle names', async () => {
    const { owner } = await setup();
    const d = await destination(owner);
    const sedan = await make(owner, 'vehicles', { name: 'Sedan' });
    const innova = await make(owner, 'vehicles', { name: 'Innova', kind: 'suv', capacity: 6 });
    const r = await make(owner, 'routes', {
      destination_id: d.id, from_point: 'NJP', to_point: 'Gangtok', distance_km: 125, duration_hours: 4.5,
      prices: [{ vehicle_id: sedan.id, price_paise: 350000 }, { vehicle_id: innova.id, price_paise: 520000 }],
    });
    expect(r).toMatchObject({ destination_name: 'Sikkim', from_point: 'NJP', distance_km: 125 });
    expect(r.prices).toEqual([
      { vehicle_id: sedan.id, vehicle_name: 'Sedan', price_paise: 350000 },
      { vehicle_id: innova.id, vehicle_name: 'Innova', price_paise: 520000 },
    ]);
  });

  it('refuse a vehicle that is unknown, from another agency, or listed twice', async () => {
    const { owner } = await setup();
    const d = await destination(owner);
    const other = await personIn(app, (await makeAgency('Other')).id, 'owner', 90);
    const theirs = await make(other.agent, 'vehicles', { name: 'Sedan' });
    const mine = await make(owner, 'vehicles', { name: 'Sedan' });
    const base = { destination_id: d.id, from_point: 'NJP', to_point: 'Gangtok' };
    for (const vehicle_id of [theirs.id, '507f1f77bcf86cd799439011']) {
      const res = await owner.post('/api/catalogue/routes').send({ ...base, prices: [{ vehicle_id, price_paise: 100 }] });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_REFERENCE');
    }
    await owner.post('/api/catalogue/routes').send({ ...base, prices: [{ vehicle_id: mine.id, price_paise: 1 }, { vehicle_id: mine.id, price_paise: 2 }] }).expect(400);
  });

  it('can be filtered by destination', async () => {
    const { owner } = await setup();
    const a = await destination(owner);
    const b = await destination(owner, 'Goa');
    await make(owner, 'routes', { destination_id: a.id, from_point: 'NJP', to_point: 'Gangtok' });
    await make(owner, 'routes', { destination_id: b.id, from_point: 'Airport', to_point: 'Calangute' });
    const res = await owner.get(`/api/catalogue/routes?destination_id=${b.id}`).expect(200);
    expect(res.body.data.items.map((x: { to_point: string }) => x.to_point)).toEqual(['Calangute']);
  });
});

describe('activities', () => {
  it('have a price per person and a destination', async () => {
    const { owner } = await setup();
    const d = await destination(owner);
    const a = await make(owner, 'activities', { name: 'Yak safari', destination_id: d.id, price_per_person_paise: 120000, duration_hours: 2 });
    expect(a).toMatchObject({ name: 'Yak safari', price_per_person_paise: 120000, destination_name: 'Sikkim', duration_hours: 2 });
    await owner.post('/api/catalogue/activities').send({ name: 'Bad', destination_id: d.id, price_per_person_paise: -5 }).expect(400);
    await owner.post('/api/catalogue/activities').send({ name: 'Bad', destination_id: '507f1f77bcf86cd799439011' }).expect(400);
  });
});

describe('removing things that are in use', () => {
  it('a destination with hotels, routes or activities cannot be deleted; hiding is offered instead', async () => {
    const { owner } = await setup();
    const d = await destination(owner);
    const hotel = await make(owner, 'hotels', { name: 'Hotel X', destination_id: d.id });
    const res = await owner.delete(`/api/catalogue/destinations/${d.id}`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('IN_USE');
    await owner.delete(`/api/catalogue/hotels/${hotel.id}`).expect(200);
    await owner.delete(`/api/catalogue/destinations/${d.id}`).expect(200);
    await owner.get(`/api/catalogue/destinations/${d.id}`).expect(404);
  });

  it('a vehicle priced on a route cannot be deleted until it is taken off the route', async () => {
    const { owner } = await setup();
    const d = await destination(owner);
    const v = await make(owner, 'vehicles', { name: 'Sedan' });
    const r = await make(owner, 'routes', { destination_id: d.id, from_point: 'NJP', to_point: 'Gangtok', prices: [{ vehicle_id: v.id, price_paise: 1000 }] });
    expect((await owner.delete(`/api/catalogue/vehicles/${v.id}`)).body.error.code).toBe('IN_USE');
    await owner.put(`/api/catalogue/routes/${r.id}`).send({ prices: [] }).expect(200);
    await owner.delete(`/api/catalogue/vehicles/${v.id}`).expect(200);
  });
});

describe('agencies are separate', () => {
  it('another agency cannot list, read, change or delete your catalogue', async () => {
    const { owner } = await setup();
    const d = await destination(owner);
    const hotel = await make(owner, 'hotels', { name: 'Hotel X', destination_id: d.id });
    const them = (await personIn(app, (await makeAgency('Other')).id, 'owner', 90)).agent;
    for (const kind of ['destinations', 'hotels', 'vehicles', 'routes', 'activities']) {
      expect((await them.get(`/api/catalogue/${kind}`).expect(200)).body.data.total).toBe(0);
    }
    await them.get(`/api/catalogue/hotels/${hotel.id}`).expect(404);
    await them.put(`/api/catalogue/hotels/${hotel.id}`).send({ name: 'Hacked' }).expect(404);
    await them.delete(`/api/catalogue/hotels/${hotel.id}`).expect(404);
    await them.delete(`/api/catalogue/destinations/${d.id}`).expect(404);
    expect((await owner.get(`/api/catalogue/hotels/${hotel.id}`).expect(200)).body.data.name).toBe('Hotel X');
  });
});

describe('who may do what', () => {
  it('sales can look but not change; operations manage; accounts have no access', async () => {
    const { owner, sales, ops, accounts } = await setup();
    const d = await destination(owner);
    await sales.get('/api/catalogue/destinations').expect(200);
    await sales.get(`/api/catalogue/destinations/${d.id}`).expect(200);
    await sales.post('/api/catalogue/destinations').send({ name: 'Goa' }).expect(403);
    await sales.put(`/api/catalogue/destinations/${d.id}`).send({ region: 'x' }).expect(403);
    await sales.delete(`/api/catalogue/destinations/${d.id}`).expect(403);

    const made = await make(ops, 'vehicles', { name: 'Sedan' });
    await ops.put(`/api/catalogue/vehicles/${made.id}`).send({ capacity: 5 }).expect(200);
    await ops.delete(`/api/catalogue/vehicles/${made.id}`).expect(200);

    for (const kind of ['destinations', 'hotels', 'vehicles', 'routes', 'activities']) {
      await accounts.get(`/api/catalogue/${kind}`).expect(403);
      await accounts.post(`/api/catalogue/${kind}`).send({}).expect(403);
    }
  });

  it('needs a session', async () => {
    await request(app).get('/api/catalogue/destinations').expect(401);
    await request(app).post('/api/catalogue/hotels').send({}).expect(401);
  });
});

describe('list filters', () => {
  it('filters hotels by star and town, vehicles by type and AC, routes by vehicle, destinations by peak', async () => {
    const org = await makeAgency('Filter Agency');
    const owner = (await personIn(app, org.id, 'owner', 41)).agent;
    const mk = async (url: string, body: object) => { const r = await owner.post(url).send(body); expect(r.status, JSON.stringify(r.body)).toBe(201); return r.body.data; };
    const peak = await mk('/api/catalogue/destinations', { name: 'Sikkim', peak_markup_percent: 20, stay_points: ['Gangtok', 'Pelling'] });
    const flat = await mk('/api/catalogue/destinations', { name: 'Goa' });
    await mk('/api/catalogue/hotels', { name: 'H3', destination_id: peak.id, star: 3, stay_point: 'Gangtok' });
    await mk('/api/catalogue/hotels', { name: 'H5', destination_id: peak.id, star: 5, stay_point: 'Pelling' });
    const sedan = await mk('/api/catalogue/vehicles', { name: 'Dzire', kind: 'sedan', ac: true });
    await mk('/api/catalogue/vehicles', { name: 'Old bus', kind: 'bus', ac: false });
    await mk('/api/catalogue/routes', { destination_id: peak.id, from_point: 'Alpha', to_point: 'Bravo', prices: [{ vehicle_id: sedan.id, price_paise: 100 }] });
    await mk('/api/catalogue/routes', { destination_id: peak.id, from_point: 'Charlie', to_point: 'Delta', prices: [] });
    const names = async (url: string) => (await owner.get(url).expect(200)).body.data.items.map((i: { name?: string; from_point?: string }) => i.name ?? i.from_point);
    expect(await names('/api/catalogue/hotels?star=5')).toEqual(['H5']);
    expect(await names('/api/catalogue/hotels?town=Gangtok')).toEqual(['H3']);
    expect(await names('/api/catalogue/vehicles?kind=bus')).toEqual(['Old bus']);
    expect(await names('/api/catalogue/vehicles?ac=true')).toEqual(['Dzire']);
    expect(await names(`/api/catalogue/routes?vehicle_id=${sedan.id}`)).toEqual(['Alpha']);
    expect(await names('/api/catalogue/destinations?peak=true')).toEqual(['Sikkim']);
    expect(await names('/api/catalogue/destinations?peak=false')).toEqual(['Goa']);
    expect(flat.id).toBeTruthy();
    await owner.get('/api/catalogue/hotels?star=9').expect(400);
  });
});
