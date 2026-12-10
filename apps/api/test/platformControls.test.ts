import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '@/app';
import { MemoryOtpSender } from '@/modules/identity/application/testing/fakes';
import { OrganizationModel } from '@/modules/organizations/infrastructure/organization.schema';
import { AuditLogModel } from '@/modules/platform/infrastructure/auditLog.schema';
import { makeAgency, personIn, wipeAll } from './factories';
import { signSession } from './helpers';

const ADMIN = '+919876500001';
const PASSWORD = 'correct horse battery';
const app = createApp({ otpSender: new MemoryOtpSender(), platformAdminPhones: [ADMIN], platformAdminPassword: PASSWORD });

beforeEach(wipeAll);

async function signInAdmin() {
  const res = await request(app).post('/api/platform/auth/login').send({ phone: ADMIN, password: PASSWORD }).expect(200);
  const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('platform_session='))!;
  const agent = request.agent(app);
  agent.set('Cookie', cookie.split(';')[0]!);
  return agent;
}

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY);
type Ids = { id: string };
const idsOf = (items: Ids[]) => items.map((i) => i.id);

/** Five agencies with every kind of plan state, so the overview and filters have something to say. */
async function seed() {
  const free = await makeAgency('alpha Free Travels');
  const soon = await makeAgency('Beta Soon Tours', { plan: 'individual', planEndsAt: inDays(5) });
  const later = await makeAgency('Gamma Later Holidays', { plan: 'enterprise', planEndsAt: inDays(40) });
  const ran = await makeAgency('Delta Ran Out Co', { plan: 'individual', planEndsAt: inDays(-3) });
  const stopped = await makeAgency('Epsilon Stopped', { plan: 'individual', planEndsAt: inDays(100) });
  await OrganizationModel.updateOne({ _id: stopped.id }, { $set: { status: 'suspended' } });
  await personIn(app, free.id, 'owner', 1);
  await personIn(app, free.id, 'sales', 2);
  await personIn(app, soon.id, 'owner', 3);
  return { free, soon, later, ran, stopped };
}

describe('overview', () => {
  it('needs a platform session', async () => {
    await request(app).get('/api/platform/overview').expect(401);
  });

  it('is all zeros and empty lists on a platform with no agencies', async () => {
    const admin = await signInAdmin();
    const o = (await admin.get('/api/platform/overview').expect(200)).body.data;
    expect(o).toEqual({
      agencies: { total: 0, active: 0, suspended: 0 },
      by_plan: { free: 0, individual: 0, enterprise: 0 },
      new_last_7_days: 0,
      new_last_30_days: 0,
      people: 0,
      ending_soon: [],
      ran_out: [],
      recent_activity: [],
    });
  });

  it('counts agencies by status and plan, and lists who needs a nudge', async () => {
    const { soon, ran } = await seed();
    const admin = await signInAdmin();
    const o = (await admin.get('/api/platform/overview').expect(200)).body.data;
    expect(o.agencies).toEqual({ total: 5, active: 4, suspended: 1 });
    expect(o.by_plan).toEqual({ free: 1, individual: 3, enterprise: 1 });
    expect(o.people).toBe(3);
    expect(idsOf(o.ending_soon)).toEqual([soon.id]); // 5 days is inside 14; 40 and 100 are not
    expect(o.ending_soon[0]).toMatchObject({ name: 'Beta Soon Tours', members: 1, plan_expired: false });
    expect(idsOf(o.ran_out)).toEqual([ran.id]);
    expect(o.ran_out[0]).toMatchObject({ plan_expired: true });
  });

  it('counts new agencies in the last 7 and 30 days', async () => {
    const { free, soon } = await seed();
    const day = (n: number) => new Date(Date.now() - n * DAY);
    await OrganizationModel.collection.updateOne({ _id: free._id }, { $set: { createdAt: day(20) } });
    await OrganizationModel.collection.updateOne({ _id: soon._id }, { $set: { createdAt: day(90) } });
    const admin = await signInAdmin();
    const o = (await admin.get('/api/platform/overview').expect(200)).body.data;
    expect(o.new_last_7_days).toBe(3);
    expect(o.new_last_30_days).toBe(4);
  });

  it('does not count people who were switched off, and shows the latest changes', async () => {
    const { free } = await seed();
    const admin = await signInAdmin();
    const members = (await admin.get(`/api/platform/agencies/${free.id}`).expect(200)).body.data.member_list;
    const sales = members.find((m: { role: string }) => m.role === 'sales');
    await admin.post(`/api/platform/agencies/${free.id}/members/${sales.user_id}/disable`).expect(200);
    const o = (await admin.get('/api/platform/overview').expect(200)).body.data;
    expect(o.people).toBe(2);
    expect(o.recent_activity).toHaveLength(1);
    expect(o.recent_activity[0]).toMatchObject({ action: 'member_disabled', org_name: 'alpha Free Travels' });
  });

  it('shows at most the eight latest changes, newest first', async () => {
    const { free } = await seed();
    const admin = await signInAdmin();
    for (let i = 0; i < 5; i++) {
      await admin.post(`/api/platform/agencies/${free.id}/suspend`).send({ reason: 'Round ' + i }).expect(200);
      await admin.post(`/api/platform/agencies/${free.id}/reactivate`).send({}).expect(200);
    }
    const o = (await admin.get('/api/platform/overview').expect(200)).body.data;
    expect(o.recent_activity).toHaveLength(8);
    expect(o.recent_activity[0].action).toBe('reactivated');
  });
});

describe('agency list: ending soon and sorting', () => {
  it('shows only paid agencies whose days end within the chosen window', async () => {
    const { soon, later } = await seed();
    const admin = await signInAdmin();
    const ids = async (qs: string) => idsOf((await admin.get(`/api/platform/agencies?${qs}`).expect(200)).body.data.items);
    expect(await ids('ending_in_days=10')).toEqual([soon.id]);
    expect(await ids('ending_in_days=60&sort=ends_soon')).toEqual([soon.id, later.id]);
    expect(await ids('ending_in_days=1')).toEqual([]);
  });

  it('keeps agencies whose days already ran out out of "ending soon"', async () => {
    const { ran } = await seed();
    const admin = await signInAdmin();
    const found = idsOf((await admin.get('/api/platform/agencies?ending_in_days=365').expect(200)).body.data.items);
    expect(found).not.toContain(ran.id);
  });

  it('sorts by name without caring about capital letters', async () => {
    const { free, soon, later, ran, stopped } = await seed();
    const admin = await signInAdmin();
    const names = (await admin.get('/api/platform/agencies?sort=name').expect(200)).body.data.items.map((r: { name: string }) => r.name);
    expect(names).toEqual(['alpha Free Travels', 'Beta Soon Tours', 'Delta Ran Out Co', 'Epsilon Stopped', 'Gamma Later Holidays']);
    expect([free, soon, later, ran, stopped]).toHaveLength(5);
  });

  it('sorts paid agencies by the day their days end, soonest first, with Free left out', async () => {
    const { soon, later, ran, stopped } = await seed();
    const admin = await signInAdmin();
    const ids = idsOf((await admin.get('/api/platform/agencies?sort=ends_soon').expect(200)).body.data.items);
    expect(ids).toEqual([ran.id, soon.id, later.id, stopped.id]);
  });

  it('pages a sorted list without repeating or skipping anyone', async () => {
    await seed();
    const admin = await signInAdmin();
    const a = (await admin.get('/api/platform/agencies?sort=name&limit=2&page=1').expect(200)).body.data.items;
    const b = (await admin.get('/api/platform/agencies?sort=name&limit=2&page=2').expect(200)).body.data.items;
    const c = (await admin.get('/api/platform/agencies?sort=name&limit=2&page=3').expect(200)).body.data.items;
    expect(new Set(idsOf([...a, ...b, ...c])).size).toBe(5);
  });

  it('refuses bad sort or window values', async () => {
    const admin = await signInAdmin();
    await admin.get('/api/platform/agencies?sort=random').expect(400);
    await admin.get('/api/platform/agencies?ending_in_days=0').expect(400);
    await admin.get('/api/platform/agencies?ending_in_days=400').expect(400);
  });
});

describe('agency detail: people and usage', () => {
  it('lists the people with their role and status, and counts only active ones as members', async () => {
    const { free } = await seed();
    const admin = await signInAdmin();
    const d = (await admin.get(`/api/platform/agencies/${free.id}`).expect(200)).body.data;
    expect(d.members).toBe(2);
    expect(d.member_list).toHaveLength(2);
    expect(d.member_list.map((m: { role: string }) => m.role).sort()).toEqual(['owner', 'sales']);
    expect(d.member_list[0]).toEqual(expect.objectContaining({ user_id: expect.any(String), phone: expect.stringMatching(/^\+91/), status: 'active' }));
  });

  it('shows what the agency has actually done, and nothing from other agencies', async () => {
    const { free, soon } = await seed();
    const owner = (await personIn(app, free.id, 'owner', 50)).agent;
    const other = (await personIn(app, soon.id, 'owner', 51)).agent;
    for (const name of ['Asha Rao', 'Ravi Kumar']) {
      await owner.post('/api/leads').send({ customer: { name, phone: '9876543210' }, destination: 'Sikkim' }).expect(201);
    }
    await other.post('/api/leads').send({ customer: { name: 'Someone Else', phone: '9811111111' }, destination: 'Goa' }).expect(201);

    const admin = await signInAdmin();
    const mine = (await admin.get(`/api/platform/agencies/${free.id}`).expect(200)).body.data.usage;
    const theirs = (await admin.get(`/api/platform/agencies/${soon.id}`).expect(200)).body.data.usage;
    expect(mine).toEqual({ leads: 2, itineraries: 0, bookings: 0, booked_paise: 0, collected_paise: 0 });
    expect(theirs.leads).toBe(1);
  });

  it('shows zeros for an agency that has done nothing yet', async () => {
    const { later } = await seed();
    const admin = await signInAdmin();
    const d = (await admin.get(`/api/platform/agencies/${later.id}`).expect(200)).body.data;
    expect(d.usage).toEqual({ leads: 0, itineraries: 0, bookings: 0, booked_paise: 0, collected_paise: 0 });
    expect(d.member_list).toEqual([]);
    expect(d.admin_note).toBeNull();
  });
});

describe('switching a person off or on', () => {
  async function scene() {
    const org = await makeAgency('Agency');
    const owner = await personIn(app, org.id, 'owner', 1);
    const sales = await personIn(app, org.id, 'sales', 2);
    const admin = await signInAdmin();
    return { org, owner, sales, admin };
  }

  it('stops that person on their next request and lets them back when switched on, leaving others alone', async () => {
    const { org, owner, sales, admin } = await scene();
    await sales.agent.get('/api/auth/me').expect(200);

    const off = await admin.post(`/api/platform/agencies/${org.id}/members/${sales.userId}/disable`).expect(200);
    expect(off.body.data.member_list.find((m: { user_id: string }) => m.user_id === sales.userId).status).toBe('disabled');
    expect(off.body.data.members).toBe(1);
    await sales.agent.get('/api/auth/me').expect(401);
    await owner.agent.get('/api/auth/me').expect(200);

    const on = await admin.post(`/api/platform/agencies/${org.id}/members/${sales.userId}/enable`).expect(200);
    expect(on.body.data.members).toBe(2);
    await sales.agent.get('/api/auth/me').expect(200);
  });

  it('records who was switched off or on, by name and role', async () => {
    const { org, sales, admin } = await scene();
    await admin.post(`/api/platform/agencies/${org.id}/members/${sales.userId}/disable`).expect(200);
    await admin.post(`/api/platform/agencies/${org.id}/members/${sales.userId}/enable`).expect(200);
    const log = (await admin.get('/api/platform/audit').expect(200)).body.data.items;
    expect(log.map((e: { action: string }) => e.action)).toEqual(['member_enabled', 'member_disabled']);
    expect(log[1]).toMatchObject({ by: ADMIN, org_name: 'Agency' });
    expect(log[1].summary).toMatch(/^Switched off sales-2 · \+\d+ \(sales\)$/);
  });

  it('will not switch off someone already off, or on someone already on', async () => {
    const { org, sales, admin } = await scene();
    const on = await admin.post(`/api/platform/agencies/${org.id}/members/${sales.userId}/enable`).expect(409);
    expect(on.body.error.code).toBe('ALREADY_ACTIVE');
    await admin.post(`/api/platform/agencies/${org.id}/members/${sales.userId}/disable`).expect(200);
    const off = await admin.post(`/api/platform/agencies/${org.id}/members/${sales.userId}/disable`).expect(409);
    expect(off.body.error.code).toBe('ALREADY_DISABLED');
    expect((await admin.get('/api/platform/audit').expect(200)).body.data.total).toBe(1);
  });

  it('cannot reach a person who belongs to a different agency', async () => {
    const { org, admin } = await scene();
    const elsewhere = await makeAgency('Elsewhere');
    const stranger = await personIn(app, elsewhere.id, 'owner', 9);
    await admin.post(`/api/platform/agencies/${org.id}/members/${stranger.userId}/disable`).expect(404);
    await stranger.agent.get('/api/auth/me').expect(200);
    expect(await AuditLogModel.countDocuments()).toBe(0);
  });

  it('says not found for an unknown agency, an unknown person or a made-up id', async () => {
    const { org, admin } = await scene();
    const nobody = '000000000000000000000000';
    await admin.post(`/api/platform/agencies/${nobody}/members/${nobody}/disable`).expect(404);
    await admin.post(`/api/platform/agencies/${org.id}/members/${nobody}/disable`).expect(404);
    await admin.post(`/api/platform/agencies/${org.id}/members/not-an-id/enable`).expect(404);
  });

  it('is only for the platform admin', async () => {
    const { org, sales, owner } = await scene();
    const url = `/api/platform/agencies/${org.id}/members/${sales.userId}/disable`;
    await request(app).post(url).expect(401);
    // Not even the agency's own owner, with a perfectly good agency session.
    await owner.agent.post(url).expect(401);
    const token = await signSession({ userId: owner.userId, orgId: org.id });
    await request(app).post(url).set('Cookie', `platform_session=${token}`).expect(401);
    await sales.agent.get('/api/auth/me').expect(200);
  });
});

describe('renaming an agency', () => {
  it('changes the name but never the number prefix, and logs it', async () => {
    const org = await makeAgency('Himalayan Escapes');
    const admin = await signInAdmin();
    const before = (await admin.get(`/api/platform/agencies/${org.id}`).expect(200)).body.data;
    expect(before.code_prefix).toBe('HE');

    const res = await admin.put(`/api/platform/agencies/${org.id}/name`).send({ name: 'Zanskar Trails' }).expect(200);
    expect(res.body.data).toMatchObject({ name: 'Zanskar Trails', code_prefix: 'HE' });

    const log = (await admin.get('/api/platform/audit').expect(200)).body.data.items[0];
    expect(log).toMatchObject({ action: 'renamed', org_name: 'Zanskar Trails', summary: 'Renamed from “Himalayan Escapes” to “Zanskar Trails”' });
  });

  it('trims the name, refuses bad ones, and logs nothing when nothing changed', async () => {
    const org = await makeAgency('Same Name');
    const admin = await signInAdmin();
    const put = (body: object) => admin.put(`/api/platform/agencies/${org.id}/name`).send(body);
    await put({ name: '  Padded Name  ' }).expect(200);
    expect((await admin.get(`/api/platform/agencies/${org.id}`).expect(200)).body.data.name).toBe('Padded Name');
    await put({ name: 'x' }).expect(400);
    await put({ name: 'a'.repeat(81) }).expect(400);
    await put({}).expect(400);
    await put({ name: 'Fine Name', extra: 1 }).expect(400);
    await put({ name: 'Padded Name' }).expect(200); // same name: not an error, not an entry
    expect(await AuditLogModel.countDocuments()).toBe(1);
  });

  it('says not found for an unknown agency', async () => {
    const admin = await signInAdmin();
    await admin.put('/api/platform/agencies/000000000000000000000000/name').send({ name: 'Whatever' }).expect(404);
  });
});

describe('admin notes', () => {
  it('keeps a private note on the agency, which only the platform admin can ever read', async () => {
    const org = await makeAgency('Agency');
    const owner = (await personIn(app, org.id, 'owner', 1)).agent;
    const admin = await signInAdmin();
    const secret = 'Owner said they will pay on the 5th. Do not suspend.';

    const res = await admin.put(`/api/platform/agencies/${org.id}/note`).send({ note: `  ${secret}  ` }).expect(200);
    expect(res.body.data.admin_note).toBe(secret);

    // None of the agency's own screens carry it.
    for (const url of ['/api/auth/me', '/api/settings/agency', '/api/settings/plan']) {
      expect(JSON.stringify((await owner.get(url).expect(200)).body), url).not.toContain('pay on the 5th');
    }
  });

  it('clears the note when sent empty, and logs that it changed but never what it said', async () => {
    const org = await makeAgency('Agency');
    const admin = await signInAdmin();
    await admin.put(`/api/platform/agencies/${org.id}/note`).send({ note: 'Sensitive detail' }).expect(200);
    const cleared = await admin.put(`/api/platform/agencies/${org.id}/note`).send({ note: '   ' }).expect(200);
    expect(cleared.body.data.admin_note).toBeNull();

    const log = (await admin.get('/api/platform/audit').expect(200)).body.data.items;
    expect(log.map((e: { summary: string }) => e.summary)).toEqual(['Admin note cleared', 'Admin note updated']);
    expect(JSON.stringify(log)).not.toContain('Sensitive detail');
  });

  it('does not log a save that changed nothing', async () => {
    const org = await makeAgency('Agency');
    const admin = await signInAdmin();
    await admin.put(`/api/platform/agencies/${org.id}/note`).send({ note: 'Same' }).expect(200);
    await admin.put(`/api/platform/agencies/${org.id}/note`).send({ note: 'Same' }).expect(200);
    await admin.put(`/api/platform/agencies/${org.id}/note`).send({ note: '' }).expect(200);
    await admin.put(`/api/platform/agencies/${org.id}/note`).send({ note: '' }).expect(200);
    expect(await AuditLogModel.countDocuments()).toBe(2);
  });

  it('refuses a note that is too long or in the wrong shape', async () => {
    const org = await makeAgency('Agency');
    const admin = await signInAdmin();
    await admin.put(`/api/platform/agencies/${org.id}/note`).send({ note: 'a'.repeat(1001) }).expect(400);
    await admin.put(`/api/platform/agencies/${org.id}/note`).send({ note: 'a'.repeat(1000) }).expect(200);
    await admin.put(`/api/platform/agencies/${org.id}/note`).send({}).expect(400);
    await admin.put(`/api/platform/agencies/${org.id}/note`).send({ note: 5 }).expect(400);
    await admin.put('/api/platform/agencies/000000000000000000000000/note').send({ note: 'x' }).expect(404);
  });
});

describe('every new route needs a platform session', () => {
  it('refuses a visitor with no session', async () => {
    const org = await makeAgency('Agency');
    const id = org.id;
    await request(app).put(`/api/platform/agencies/${id}/name`).send({ name: 'Hacked Name' }).expect(401);
    await request(app).put(`/api/platform/agencies/${id}/note`).send({ note: 'x' }).expect(401);
    await request(app).get('/api/platform/overview').expect(401);
    expect((await OrganizationModel.findById(id))!.name).toBe('Agency');
  });
});
