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

async function setup() {
  const org = await makeAgency('Agency', { plan: 'individual', planEndsAt: new Date(Date.now() + 30 * 86_400_000) });
  const owner = (await personIn(app, org.id, 'owner', 1)).agent;
  const sales = (await personIn(app, org.id, 'sales', 3)).agent;
  const other = (await personIn(app, org.id, 'sales', 7)).agent;
  const accounts = (await personIn(app, org.id, 'accounts', 5)).agent;
  const dest = await post(owner, '/api/catalogue/destinations', { name: 'Sikkim' });
  const hotel = await post(owner, '/api/catalogue/hotels', { name: 'Hotel H', destination_id: dest.id, room_types: [{ name: 'Deluxe', cp_paise: 400000 }] });
  const body = {
    title: 'Sikkim 2N', customer_name: 'Asha Rao', destination_id: dest.id, nights: 2, adults: 2,
    days: [{ title: 'Arrive', stay_point: 'Gangtok' }, { title: 'Local', stay_point: 'Gangtok' }, { title: 'Depart' }],
    options: ['3 star', '4 star'].map((name) => ({ name, stays: [1, 2].map((day) => ({ day, hotel_id: hotel.id, room_name: 'Deluxe', meal_plan: 'cp' })) })),
  };
  const it = await post(sales, '/api/itineraries', body);
  return { org, owner, sales, other, accounts, it };
}

describe('sharing', () => {
  it('creates one link, marks shared, and keeps the same link on repeat', async () => {
    const { sales, it } = await setup();
    expect(it.share).toBeNull();
    const a = (await sales.post(`/api/itineraries/${it.id}/share`).expect(200)).body.data;
    expect(a.status).toBe('shared');
    expect(a.path).toBe(`/p/${a.token}`);
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{20,64}$/);
    const b = (await sales.post(`/api/itineraries/${it.id}/share`).expect(200)).body.data;
    expect(b.token).toBe(a.token);
    const got = (await sales.get(`/api/itineraries/${it.id}`).expect(200)).body.data;
    expect(got.status).toBe('shared');
    expect(got.share.token).toBe(a.token);
    expect(JSON.stringify(got)).not.toContain('share_token');
  });

  it('only people who can edit it may share; another salesperson cannot see it', async () => {
    const { other, accounts, it } = await setup();
    await other.post(`/api/itineraries/${it.id}/share`).expect(404);
    await accounts.post(`/api/itineraries/${it.id}/share`).expect(403);
    await request(app).post(`/api/itineraries/${it.id}/share`).expect(401);
  });
});

describe('the customer link', () => {
  const share = async (sales: Agent, id: string) => (await sales.post(`/api/itineraries/${id}/share`)).body.data.token as string;

  it('shows the proposal without a login, with no costs or markup', async () => {
    const { sales, it } = await setup();
    const token = await share(sales, it.id);
    const res = await request(app).get(`/api/share/${token}`).expect(200);
    expect(res.body.data).toMatchObject({ code: 'AGE-IT-00001', customer_name: 'Asha Rao', destination_name: 'Sikkim', response: null });
    expect(res.body.data.options).toHaveLength(2);
    const text = JSON.stringify(res.body.data);
    for (const leak of ['markup', 'hotel_paise', 'org_id', 'share_token', token]) expect(text).not.toContain(leak);
  });

  it('gives the same not-found for a bad, unknown or unshared link', async () => {
    const { it } = await setup();
    await request(app).get('/api/share/short').expect(404);
    await request(app).get(`/api/share/${'a'.repeat(32)}`).expect(404);
    expect(it.share).toBeNull();
  });

  it('records an approval for a chosen option and locks the itinerary', async () => {
    const { sales, it } = await setup();
    const token = await share(sales, it.id);
    const res = await request(app).post(`/api/share/${token}/respond`).send({ action: 'approved', option_name: '4 star', message: 'Looks good' }).expect(200);
    expect(res.body.data.response).toMatchObject({ action: 'approved', option_name: '4 star', message: 'Looks good' });
    const mine = (await sales.get(`/api/itineraries/${it.id}`)).body.data;
    expect(mine.status).toBe('approved');
    expect(mine.response.option_name).toBe('4 star');
    await sales.put(`/api/itineraries/${it.id}`).send({ title: 'x y z' }).expect(409);
    await request(app).post(`/api/share/${token}/respond`).send({ action: 'changes_requested', message: 'wait' }).expect(409);
    // sharing again does not reopen an approved trip
    expect((await sales.post(`/api/itineraries/${it.id}/share`)).body.data.status).toBe('approved');
  });

  it('needs a valid option to approve, and a message to ask for changes', async () => {
    const { sales, it } = await setup();
    const token = await share(sales, it.id);
    await request(app).post(`/api/share/${token}/respond`).send({ action: 'approved' }).expect(400);
    await request(app).post(`/api/share/${token}/respond`).send({ action: 'approved', option_name: 'Nope' }).expect(400);
    await request(app).post(`/api/share/${token}/respond`).send({ action: 'changes_requested' }).expect(400);
    await request(app).post(`/api/share/${token}/respond`).send({ action: 'bogus' }).expect(400);
  });

  it('changes requested can be fixed and shared again, then approved', async () => {
    const { sales, it } = await setup();
    const token = await share(sales, it.id);
    await request(app).post(`/api/share/${token}/respond`).send({ action: 'changes_requested', message: 'Add a day' }).expect(200);
    expect((await sales.get(`/api/itineraries/${it.id}`)).body.data).toMatchObject({ status: 'changes_requested', response: { message: 'Add a day' } });
    await sales.put(`/api/itineraries/${it.id}`).send({ notes: 'Added a day' }).expect(200);
    const again = (await sales.post(`/api/itineraries/${it.id}/share`)).body.data;
    expect(again).toMatchObject({ token, status: 'shared' });
    expect((await sales.get(`/api/itineraries/${it.id}`)).body.data.response).toBeNull();
    await request(app).post(`/api/share/${token}/respond`).send({ action: 'approved', option_name: '3 star' }).expect(200);
  });

  it('cannot answer an itinerary that is only a draft (no link exists)', async () => {
    await setup();
    await request(app).post(`/api/share/${'b'.repeat(32)}/respond`).send({ action: 'approved', option_name: 'x' }).expect(404);
  });
});
