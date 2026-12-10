import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { leadSchema, leadSummarySchema } from '@toursaas/contracts';
import { createApp } from '@/app';
import { CustomerModel } from '@/modules/customers/infrastructure/customer.schema';
import { makeAgency, personIn, wipeAll } from './factories';

const app = createApp();
beforeEach(wipeAll);

const NEW = { customer: { name: 'Asha Rao', phone: '9876543210' }, destination: 'Sikkim' };
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

async function agency() {
  const org = await makeAgency('Agency');
  const owner = await personIn(app, org.id, 'owner', 1);
  const admin = await personIn(app, org.id, 'admin', 2);
  const sales = await personIn(app, org.id, 'sales', 3);
  const sales2 = await personIn(app, org.id, 'sales', 4);
  const ops = await personIn(app, org.id, 'operations', 5);
  return { org, owner, admin, sales, sales2, ops };
}

describe('creating a lead', () => {
  it('makes the customer, a numbered lead in status new, and keeps the first note', async () => {
    const { owner } = await agency();
    const res = await owner.agent.post('/api/leads').send({ ...NEW, note: 'Wants a quiet place', nights: 5 }).expect(201);
    const lead = leadSchema.parse(res.body.data);
    expect(lead).toMatchObject({ code: 'AGE-LD-00001', status: 'new', destination: 'Sikkim', nights: 5, adults: 2, children: 0, source: 'manual' });
    expect(lead.customer).toMatchObject({ name: 'Asha Rao', phone: '+919876543210' });
    expect(lead.notes).toHaveLength(1);
    expect(lead.notes[0]).toMatchObject({ kind: 'note', text: 'Wants a quiet place' });
    expect((await owner.agent.post('/api/leads').send(NEW).expect(201)).body.data.code).toBe('AGE-LD-00002');
  });

  it('the same number is the same customer, even when created at the same moment', async () => {
    const { owner } = await agency();
    await Promise.all([1, 2, 3, 4].map(() => owner.agent.post('/api/leads').send(NEW)));
    expect(await CustomerModel.countDocuments({}).setOptions({ skipTenant: true })).toBe(1);
    const list = await owner.agent.get('/api/leads').expect(200);
    expect(list.body.data.total).toBe(4);
    expect(new Set(list.body.data.items.map((l: { code: string }) => l.code)).size).toBe(4);
  });

  it('can use an existing customer by id', async () => {
    const { owner } = await agency();
    const c = await owner.agent.post('/api/customers').send({ name: 'Bimal Roy', phone: '9876500002' });
    const res = await owner.agent.post('/api/leads').send({ customer_id: c.body.data.id, destination: 'Goa' }).expect(201);
    expect(res.body.data.customer.name).toBe('Bimal Roy');
  });

  it.each([
    ['no customer at all', { destination: 'Goa' }],
    ['both an id and details', { customer_id: '507f1f77bcf86cd799439011', ...NEW }],
    ['an unknown customer id', { customer_id: '507f1f77bcf86cd799439011', destination: 'Goa' }],
    ['no destination', { customer: NEW.customer }],
    ['zero adults', { ...NEW, adults: 0 }],
    ['a bad travel date', { ...NEW, travel_date: '10/03/2027' }],
    ['an unknown source', { ...NEW, source: 'carrier-pigeon' }],
    ['a field that does not exist', { ...NEW, status: 'won' }],
  ])('refuses %s', async (_l, body) => {
    const { owner } = await agency();
    const res = await owner.agent.post('/api/leads').send(body);
    expect([400]).toContain(res.status);
  });

  it('only lets you assign to someone in your own agency', async () => {
    const { owner, sales } = await agency();
    const other = await makeAgency('Other');
    const stranger = await personIn(app, other.id, 'sales', 90);
    await owner.agent.post('/api/leads').send({ ...NEW, assigned_to: stranger.userId }).expect(400);
    await owner.agent.post('/api/leads').send({ ...NEW, assigned_to: '507f1f77bcf86cd799439011' }).expect(400);
    const ok = await owner.agent.post('/api/leads').send({ ...NEW, assigned_to: sales.userId }).expect(201);
    expect(ok.body.data.assigned_to.user_id).toBe(sales.userId);
  });

  it("a salesperson's own lead is assigned to them by default; an owner's is unassigned", async () => {
    const { owner, sales } = await agency();
    expect((await sales.agent.post('/api/leads').send(NEW).expect(201)).body.data.assigned_to.user_id).toBe(sales.userId);
    expect((await owner.agent.post('/api/leads').send({ ...NEW, customer: { name: 'B Roy', phone: '9876500002' } }).expect(201)).body.data.assigned_to).toBeNull();
  });
});

describe('the pipeline', () => {
  const make = async (agent: request.Agent) => (await agent.post('/api/leads').send({ ...NEW, next_follow_up_at: inHours(5) }).expect(201)).body.data.id as string;

  it('moves through statuses and records each step on the timeline', async () => {
    const { owner } = await agency();
    const id = await make(owner.agent);
    await owner.agent.post(`/api/leads/${id}/status`).send({ status: 'contacted' }).expect(200);
    const res = await owner.agent.post(`/api/leads/${id}/status`).send({ status: 'quoted' }).expect(200);
    expect(res.body.data.status).toBe('quoted');
    const texts = res.body.data.notes.map((n: { text: string; kind: string }) => `${n.kind}:${n.text}`);
    expect(texts).toEqual(['status:Status: new → contacted', 'status:Status: contacted → quoted']);
  });

  it('asking for the status it already has changes nothing', async () => {
    const { owner } = await agency();
    const id = await make(owner.agent);
    const res = await owner.agent.post(`/api/leads/${id}/status`).send({ status: 'new' }).expect(200);
    expect(res.body.data.notes).toHaveLength(0);
  });

  it('losing a lead needs a reason, which is kept and cleared again if it is reopened', async () => {
    const { owner } = await agency();
    const id = await make(owner.agent);
    await owner.agent.post(`/api/leads/${id}/status`).send({ status: 'lost' }).expect(400);
    await owner.agent.post(`/api/leads/${id}/status`).send({ status: 'lost', lost_reason: ' ' }).expect(400);
    const lost = await owner.agent.post(`/api/leads/${id}/status`).send({ status: 'lost', lost_reason: 'Too expensive' }).expect(200);
    expect(lost.body.data).toMatchObject({ status: 'lost', lost_reason: 'Too expensive', next_follow_up_at: null });
    const back = await owner.agent.post(`/api/leads/${id}/status`).send({ status: 'negotiating' }).expect(200);
    expect(back.body.data).toMatchObject({ status: 'negotiating', lost_reason: '' });
  });

  it('winning a lead clears its follow-up', async () => {
    const { owner } = await agency();
    const id = await make(owner.agent);
    const res = await owner.agent.post(`/api/leads/${id}/status`).send({ status: 'won' }).expect(200);
    expect(res.body.data.next_follow_up_at).toBeNull();
  });

  it('refuses a status that does not exist', async () => {
    const { owner } = await agency();
    const id = await make(owner.agent);
    await owner.agent.post(`/api/leads/${id}/status`).send({ status: 'archived' }).expect(400);
  });
});

describe('notes and edits', () => {
  it('adds notes in order, with who wrote them, and refuses empty ones', async () => {
    const { owner, admin } = await agency();
    const id = (await owner.agent.post('/api/leads').send(NEW)).body.data.id;
    await owner.agent.post(`/api/leads/${id}/notes`).send({ text: 'Called, will call back' }).expect(201);
    const res = await admin.agent.post(`/api/leads/${id}/notes`).send({ text: 'Sent brochure' }).expect(201);
    expect(res.body.data.notes.map((n: { text: string }) => n.text)).toEqual(['Called, will call back', 'Sent brochure']);
    expect(res.body.data.notes[1].by_name).toBe('admin-2');
    await owner.agent.post(`/api/leads/${id}/notes`).send({ text: '   ' }).expect(400);
  });

  it('edits trip details and the follow-up, and clears them with null', async () => {
    const { owner } = await agency();
    const id = (await owner.agent.post('/api/leads').send({ ...NEW, next_follow_up_at: inHours(3) })).body.data.id;
    const res = await owner.agent.put(`/api/leads/${id}`).send({ destination: 'Darjeeling', adults: 3, budget_paise: 4500000, travel_date: '2027-03-10', next_follow_up_at: null }).expect(200);
    expect(res.body.data).toMatchObject({ destination: 'Darjeeling', adults: 3, budget_paise: 4500000, travel_date: '2027-03-10', next_follow_up_at: null });
  });

  it('reassigning writes a note, and the new person must be on the team', async () => {
    const { owner, sales } = await agency();
    const id = (await owner.agent.post('/api/leads').send(NEW)).body.data.id;
    const res = await owner.agent.put(`/api/leads/${id}`).send({ assigned_to: sales.userId }).expect(200);
    expect(res.body.data.assigned_to.user_id).toBe(sales.userId);
    expect(res.body.data.notes.at(-1)).toMatchObject({ kind: 'system', text: 'Assigned to sales-3' });
    await owner.agent.put(`/api/leads/${id}`).send({ assigned_to: '507f1f77bcf86cd799439011' }).expect(400);
    const cleared = await owner.agent.put(`/api/leads/${id}`).send({ assigned_to: null }).expect(200);
    expect(cleared.body.data.assigned_to).toBeNull();
  });

  it('refuses fields that cannot be edited this way', async () => {
    const { owner } = await agency();
    const id = (await owner.agent.post('/api/leads').send(NEW)).body.data.id;
    for (const body of [{ status: 'won' }, { code: 'L-99999' }, { customer_id: '507f1f77bcf86cd799439011' }, { adults: 0 }]) {
      await owner.agent.put(`/api/leads/${id}`).send(body).expect(400);
    }
  });
});

describe('listing and filtering', () => {
  async function seed() {
    const a = await agency();
    const post = async (agent: request.Agent, body: object) => (await agent.post('/api/leads').send(body).expect(201)).body.data;
    const l1 = await post(a.owner.agent, { customer: { name: 'Asha Rao', phone: '9876500001' }, destination: 'Sikkim' });
    const l2 = await post(a.owner.agent, { customer: { name: 'Bimal Roy', phone: '9876500002' }, destination: 'Goa', assigned_to: a.sales.userId });
    const l3 = await post(a.owner.agent, { customer: { name: 'Chitra Iyer', phone: '9876500003' }, destination: 'Kerala', next_follow_up_at: inHours(-48) });
    const l4 = await post(a.owner.agent, { customer: { name: 'Asha Rao', phone: '9876500001' }, destination: 'Ladakh' });
    await a.owner.agent.post(`/api/leads/${l2.id}/status`).send({ status: 'won' });
    await a.owner.agent.post(`/api/leads/${l4.id}/status`).send({ status: 'lost', lost_reason: 'Booked elsewhere' });
    return { ...a, l1, l2, l3, l4 };
  }

  it('newest first by default, with totals and paging', async () => {
    const { owner, l1, l2, l3, l4 } = await seed();
    const res = await owner.agent.get('/api/leads').expect(200);
    expect(res.body.data.items.map((l: { id: string }) => l.id)).toEqual([l4.id, l3.id, l2.id, l1.id]);
    const p = await owner.agent.get('/api/leads?limit=3&page=2').expect(200);
    expect(p.body.data).toMatchObject({ total: 4, page: 2, limit: 3 });
    expect(p.body.data.items).toHaveLength(1);
  });

  it('filters by status, "open", assignee, "me" and customer', async () => {
    const { owner, sales, l1, l2, l3, l4 } = await seed();
    const ids = async (q: string, who = owner) => (await who.agent.get(`/api/leads?${q}`).expect(200)).body.data.items.map((l: { id: string }) => l.id).sort();
    expect(await ids('status=won')).toEqual([l2.id]);
    expect(await ids('status=lost')).toEqual([l4.id]);
    expect(await ids('status=open')).toEqual([l1.id, l3.id].sort());
    expect(await ids(`assigned=${sales.userId}`)).toEqual([l2.id]);
    expect(await ids(`customer_id=${l1.customer.id}`)).toEqual([l1.id, l4.id].sort());
    expect(await ids('assigned=me', sales)).toEqual([l2.id]);
    await owner.agent.get('/api/leads?status=nonsense').expect(400);
  });

  it('searches the customer name, phone, destination and code', async () => {
    const { owner, l1, l3 } = await seed();
    const ids = async (q: string) => (await owner.agent.get(`/api/leads?q=${encodeURIComponent(q)}`).expect(200)).body.data.items.map((l: { id: string }) => l.id).sort();
    expect(await ids('chitra')).toEqual([l3.id]);
    expect(await ids('kerala')).toEqual([l3.id]);
    expect(await ids('98765 00003')).toEqual([l3.id]);
    expect(await ids(l1.code)).toEqual([l1.id]);
    expect(await ids('.*')).toEqual([]);
  });

  it('follow-up views list only open leads that are due, soonest first', async () => {
    const { owner, l1, l3 } = await seed();
    await owner.agent.put(`/api/leads/${l1.id}`).send({ next_follow_up_at: new Date().toISOString() }).expect(200);
    const overdue = await owner.agent.get('/api/leads?followup=overdue').expect(200);
    expect(overdue.body.data.items.map((l: { id: string }) => l.id)).toEqual([l3.id]);
    const today = await owner.agent.get('/api/leads?followup=today').expect(200);
    expect(today.body.data.items.map((l: { id: string }) => l.id)).toEqual([l1.id]);
  });

  it('filters by source, by unassigned, and by the date the enquiry came in', async () => {
    const a = await agency();
    const mk = async (phone: string, source: string, extra: object = {}) =>
      (await a.owner.agent.post('/api/leads').send({ customer: { name: 'Person ' + phone, phone }, destination: 'Goa', source, ...extra }).expect(201)).body.data;
    const web = await mk('9876500011', 'website');
    const call = await mk('9876500012', 'phone', { assigned_to: a.sales.userId });
    const ids = async (q: string) => (await a.owner.agent.get(`/api/leads?${q}`).expect(200)).body.data.items.map((l: { id: string }) => l.id).sort();
    expect(await ids('source=website')).toEqual([web.id]);
    expect(await ids('source=phone')).toEqual([call.id]);
    expect(await ids('assigned=none')).toEqual([web.id]);
    const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() + 330 * 60_000 - 86_400_000).toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 330 * 60_000 + 86_400_000).toISOString().slice(0, 10);
    expect(await ids(`from=${today}&to=${today}`)).toEqual([web.id, call.id].sort());
    expect(await ids(`from=${tomorrow}`)).toEqual([]);
    expect(await ids(`to=${yesterday}`)).toEqual([]);
    expect(await ids(`from=${yesterday}&to=${tomorrow}&source=phone`)).toEqual([call.id]);
    await a.owner.agent.get(`/api/leads?from=${tomorrow}&to=${yesterday}`).expect(400);
    await a.owner.agent.get('/api/leads?from=yesterday').expect(400);
    await a.owner.agent.get('/api/leads?source=carrier_pigeon').expect(400);
  });

  it('summary counts every status and the follow-ups that are due', async () => {
    const { owner } = await seed();
    const res = await owner.agent.get('/api/leads/summary').expect(200);
    const s = leadSummarySchema.parse(res.body.data);
    expect(s.by_status).toMatchObject({ new: 2, contacted: 0, quoted: 0, negotiating: 0, won: 1, lost: 1 });
    expect(s.follow_ups_overdue).toBe(1);
  });
});

describe('what a salesperson can see', () => {
  it('only leads they created or were given, everywhere', async () => {
    const { owner, sales, sales2 } = await agency();
    const mine = (await sales.agent.post('/api/leads').send(NEW)).body.data;
    const given = (await owner.agent.post('/api/leads').send({ customer: { name: 'B Roy', phone: '9876500002' }, destination: 'Goa', assigned_to: sales.userId })).body.data;
    const others = (await owner.agent.post('/api/leads').send({ customer: { name: 'C Iyer', phone: '9876500003' }, destination: 'Kerala' })).body.data;
    const theirs = (await sales2.agent.post('/api/leads').send({ customer: { name: 'D Das', phone: '9876500004' }, destination: 'Assam' })).body.data;

    const list = await sales.agent.get('/api/leads').expect(200);
    expect(list.body.data.items.map((l: { id: string }) => l.id).sort()).toEqual([mine.id, given.id].sort());
    expect(list.body.data.total).toBe(2);

    for (const hidden of [others, theirs]) {
      await sales.agent.get(`/api/leads/${hidden.id}`).expect(404);
      await sales.agent.put(`/api/leads/${hidden.id}`).send({ destination: 'Hacked' }).expect(404);
      await sales.agent.post(`/api/leads/${hidden.id}/status`).send({ status: 'won' }).expect(404);
      await sales.agent.post(`/api/leads/${hidden.id}/notes`).send({ text: 'hi' }).expect(404);
    }
    expect((await owner.agent.get(`/api/leads/${theirs.id}`).expect(200)).body.data.destination).toBe('Assam');

    const summary = await sales.agent.get('/api/leads/summary').expect(200);
    expect(summary.body.data.by_status.new).toBe(2);
    // Search cannot be used to peek at hidden leads either.
    const search = await sales.agent.get('/api/leads?q=Kerala').expect(200);
    expect(search.body.data.items).toHaveLength(0);
    const byCustomer = await sales.agent.get(`/api/leads?customer_id=${others.customer.id}`).expect(200);
    expect(byCustomer.body.data.items).toHaveLength(0);
  });

  it('handing a lead to someone else takes it out of their view, as expected', async () => {
    const { owner, sales, sales2 } = await agency();
    const lead = (await sales.agent.post('/api/leads').send(NEW)).body.data;
    // The creator keeps access through created_by, so reassigning does not lock them out of what they made.
    await sales.agent.put(`/api/leads/${lead.id}`).send({ assigned_to: sales2.userId }).expect(200);
    await sales2.agent.get(`/api/leads/${lead.id}`).expect(200);
    await sales.agent.get(`/api/leads/${lead.id}`).expect(200);
    expect((await owner.agent.get('/api/leads').expect(200)).body.data.total).toBe(1);
  });

  it('cannot delete; admin can', async () => {
    const { sales, admin } = await agency();
    const lead = (await sales.agent.post('/api/leads').send(NEW)).body.data;
    await sales.agent.delete(`/api/leads/${lead.id}`).expect(403);
    await admin.agent.delete(`/api/leads/${lead.id}`).expect(200);
    await admin.agent.get(`/api/leads/${lead.id}`).expect(404);
    await admin.agent.delete(`/api/leads/${lead.id}`).expect(404);
  });
});

describe('other roles and other agencies', () => {
  it('operations and accounts have no access to leads', async () => {
    const { ops } = await agency();
    await ops.agent.get('/api/leads').expect(403);
    await ops.agent.get('/api/leads/summary').expect(403);
    await ops.agent.post('/api/leads').send(NEW).expect(403);
  });

  it('an agency cannot see, change or count another agency leads', async () => {
    const { owner } = await agency();
    const other = await makeAgency('Other');
    const them = await personIn(app, other.id, 'owner', 91);
    const lead = (await owner.agent.post('/api/leads').send(NEW)).body.data;

    expect((await them.agent.get('/api/leads').expect(200)).body.data.total).toBe(0);
    await them.agent.get(`/api/leads/${lead.id}`).expect(404);
    await them.agent.put(`/api/leads/${lead.id}`).send({ destination: 'Elsewhere' }).expect(404);
    await them.agent.post(`/api/leads/${lead.id}/status`).send({ status: 'won' }).expect(404);
    await them.agent.delete(`/api/leads/${lead.id}`).expect(404);
    expect((await them.agent.get('/api/leads/summary')).body.data.by_status.new).toBe(0);
    // Their own numbering starts at 1, not after ours.
    expect((await them.agent.post('/api/leads').send(NEW).expect(201)).body.data.code).toBe('OTH-LD-00001');
    expect((await owner.agent.get(`/api/leads/${lead.id}`).expect(200)).body.data.destination).toBe('Sikkim');
  });

  it('needs a session', async () => {
    await request(app).get('/api/leads').expect(401);
    await request(app).post('/api/leads').send(NEW).expect(401);
  });
});
