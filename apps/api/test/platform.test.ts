import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '@/app';
import { parseAdminPhones } from '@/container';
import { MemoryOtpSender } from '@/modules/identity/application/testing/fakes';
import { OrganizationModel } from '@/modules/organizations/infrastructure/organization.schema';
import { AuditLogModel } from '@/modules/platform/infrastructure/auditLog.schema';
import { makeAgency, personIn, wipeAll } from './factories';
import { signSession } from './helpers';

const ADMIN = '+919876500001';
const OTHER_ADMIN = '+919876500002';
const STRANGER = '+919876599999';
const PASSWORD = 'correct horse battery';

const sender = new MemoryOtpSender();
const app = createApp({ otpSender: sender, platformAdminPhones: [ADMIN, OTHER_ADMIN], platformAdminPassword: PASSWORD });

beforeEach(async () => {
  sender.sent.clear();
  await wipeAll();
});

/** A separate app has separate wrong-password counts, so a test that fails on purpose cannot lock the shared one. */
const fresh = () => createApp({ otpSender: sender, platformAdminPhones: [ADMIN, OTHER_ADMIN], platformAdminPassword: PASSWORD });

const login = (phone: string, password: string, theApp = app) => request(theApp).post('/api/platform/auth/login').send({ phone, password });

/** Sign in with the right password; returns the platform session token from the cookie. */
async function adminToken(phone = ADMIN) {
  const res = await login(phone, PASSWORD).expect(200);
  const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('platform_session='))!;
  expect(cookie).toMatch(/HttpOnly/i);
  return /^platform_session=([^;]+)/.exec(cookie)![1]!;
}

/** An agent already holding a platform admin's session cookie. */
async function signInAdmin(phone = ADMIN) {
  const agent = request.agent(app);
  agent.set('Cookie', `platform_session=${await adminToken(phone)}`);
  return agent;
}

const inDays = (n: number) => new Date(Date.now() + 330 * 60_000 + n * 86_400_000).toISOString().slice(0, 10);

describe('signing in as platform admin', () => {
  it('signs in an admin number with the password, and the session says who they are', async () => {
    const res = await login(ADMIN, PASSWORD).expect(200);
    expect(String(res.headers['set-cookie'])).toMatch(/platform_session=.*HttpOnly/i);
    const admin = await signInAdmin();
    expect((await admin.get('/api/platform/me').expect(200)).body.data).toEqual({ phone: ADMIN });
  });

  it('takes the number in any common way of writing it', async () => {
    await login('98765 00001', PASSWORD).expect(200);
    await login('+91 98765 00001', PASSWORD).expect(200);
  });

  it('refuses a wrong password, and a number that is not an admin, with the very same answer', async () => {
    const own = fresh();
    const wrongPassword = await login(ADMIN, 'not the password', own).expect(401);
    const stranger = await login(STRANGER, PASSWORD, own).expect(401);
    const badNumber = await login('12345678901', PASSWORD, own).expect(401); // long enough, but not a real number
    await login('123', PASSWORD, own).expect(400); //                          too short to be a number at all
    const same = (r: { body: { error: { code: string; message: string } } }) => ({ code: r.body.error.code, message: r.body.error.message });
    expect(same(wrongPassword)).toEqual(same(stranger));
    expect(same(wrongPassword)).toEqual(same(badNumber));
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
    for (const r of [wrongPassword, stranger, badNumber]) expect(r.headers['set-cookie']).toBeUndefined();
  });

  it('does not mix up a password that only starts like the right one', async () => {
    const own = fresh();
    await login(ADMIN, PASSWORD.slice(0, -1), own).expect(401);
    await login(ADMIN, PASSWORD + 'x', own).expect(401);
    await login(ADMIN, PASSWORD.toUpperCase(), own).expect(401);
  });

  it('does not accept the agency login code in place of the password', async () => {
    await request(app).post('/api/auth/otp/request').send({ phone: ADMIN }).expect(200);
    const code = sender.sent.get(ADMIN)!;
    await login(ADMIN, code, fresh()).expect(401);
  });

  it('locks a number after repeated wrong passwords, even for the right one, then says nothing more', async () => {
    const own = createApp({ otpSender: sender, platformAdminPhones: [ADMIN], platformAdminPassword: PASSWORD });
    for (let i = 0; i < 5; i++) await login(ADMIN, 'wrong ' + i, own).expect(401);
    const locked = await login(ADMIN, PASSWORD, own).expect(429);
    expect(locked.body.error.code).toBe('LOGIN_LOCKED');
    // A stranger's number locks in the same way, so the lock reveals nothing about who is an admin.
    for (let i = 0; i < 5; i++) await login(STRANGER, 'wrong', own).expect(401);
    await login(STRANGER, 'wrong', own).expect(429);
  });

  it('lets nobody in when no password is set, or when the admin list is empty', async () => {
    const noPassword = createApp({ otpSender: sender, platformAdminPhones: [ADMIN], platformAdminPassword: '' });
    await login(ADMIN, '', noPassword).expect(400); // an empty password is not even a well-formed request
    await login(ADMIN, 'anything', noPassword).expect(401);
    const noAdmins = createApp({ otpSender: sender, platformAdminPhones: [], platformAdminPassword: PASSWORD });
    await login(ADMIN, PASSWORD, noAdmins).expect(401);
  });

  it('rejects a request with no password at all', async () => {
    await request(app).post('/api/platform/auth/login').send({ phone: ADMIN }).expect(400);
    await request(app).post('/api/platform/auth/login').send({ password: PASSWORD }).expect(400);
  });

  it('has no code-based sign-in: those paths hand out no session', async () => {
    const a = await request(app).post('/api/platform/auth/otp/request').send({ phone: ADMIN });
    const b = await request(app).post('/api/platform/auth/otp/verify').send({ phone: ADMIN, code: '123456' });
    for (const r of [a, b]) {
      expect(r.status).toBe(401);
      expect(r.headers['set-cookie']).toBeUndefined();
    }
    expect(sender.sent.has(ADMIN)).toBe(false);
  });

  it('signs out by clearing the cookie', async () => {
    const res = await request(app).post('/api/platform/auth/logout').expect(200);
    expect(String(res.headers['set-cookie'])).toMatch(/platform_session=;/);
  });
});

describe('platform admin and agencies stay apart', () => {
  it('needs a platform session for every route', async () => {
    const id = (await makeAgency('Agency')).id;
    for (const [method, url] of [
      ['get', '/api/platform/me'],
      ['get', '/api/platform/agencies'],
      ['get', `/api/platform/agencies/${id}`],
      ['put', `/api/platform/agencies/${id}/plan`],
      ['post', `/api/platform/agencies/${id}/suspend`],
      ['post', `/api/platform/agencies/${id}/reactivate`],
      ['get', '/api/platform/audit'],
    ] as const) {
      await request(app)[method](url).expect(401);
    }
  });

  it('does not accept an agency session, even an owner, in its place', async () => {
    const org = await makeAgency('Agency');
    const { userId } = await personIn(app, org.id, 'owner', 1);
    const agencyToken = await signSession({ userId, orgId: org.id });
    await request(app).get('/api/platform/agencies').set('Cookie', `session=${agencyToken}`).expect(401);
    await request(app).get('/api/platform/agencies').set('Cookie', `platform_session=${agencyToken}`).expect(401);
  });

  it('does not accept a platform session as an agency session', async () => {
    const token = await adminToken();
    await request(app).get('/api/auth/me').set('Cookie', `session=${token}`).expect(401);
    await request(app).get('/api/settings/plan').set('Cookie', `session=${token}`).expect(401);
  });

  it('refuses a made-up or damaged token', async () => {
    await request(app).get('/api/platform/me').set('Cookie', 'platform_session=not-a-token').expect(401);
  });

  it('checks the admin list on every request, so removing a number locks that person out at once', async () => {
    const token = await adminToken(OTHER_ADMIN);
    await request(app).get('/api/platform/me').set('Cookie', `platform_session=${token}`).expect(200);
    const stricter = createApp({ otpSender: sender, platformAdminPhones: [ADMIN], platformAdminPassword: PASSWORD });
    await request(stricter).get('/api/platform/me').set('Cookie', `platform_session=${token}`).expect(401);
  });

  it('reads admin numbers from the setting, in any common way of writing them', () => {
    expect(parseAdminPhones('9876500001, +91 98765 00002 ,')).toEqual([ADMIN, OTHER_ADMIN]);
    expect(parseAdminPhones('')).toEqual([]);
    expect(() => parseAdminPhones('12345')).toThrow(/not valid/);
  });
});

describe('agency list', () => {
  async function seed() {
    const a = await makeAgency('Himalayan Escapes');
    const b = await makeAgency('Beach Break (Goa)', { plan: 'individual', planEndsAt: new Date(Date.now() + 20 * 86_400_000) });
    const c = await makeAgency('Old Paid Co', { plan: 'individual', planEndsAt: new Date(Date.now() - 86_400_000) });
    await OrganizationModel.updateOne({ _id: c.id }, { $set: { status: 'suspended' } });
    await personIn(app, a.id, 'owner', 1);
    await personIn(app, a.id, 'sales', 2);
    await personIn(app, b.id, 'owner', 3);
    return { a, b, c };
  }

  it('shows every agency, newest first, with plan, status and member count', async () => {
    const { a, b, c } = await seed();
    const admin = await signInAdmin();
    const res = await admin.get('/api/platform/agencies').expect(200);
    expect(res.body.data).toMatchObject({ total: 3, page: 1, limit: 20 });
    const byId = Object.fromEntries(res.body.data.items.map((r: { id: string }) => [r.id, r]));
    expect(byId[a.id]).toMatchObject({ name: 'Himalayan Escapes', plan: 'free', status: 'active', members: 2, plan_expired: false, code_prefix: 'HE' });
    expect(byId[b.id]).toMatchObject({ plan: 'individual', members: 1, plan_expired: false });
    expect(byId[c.id]).toMatchObject({ status: 'suspended', members: 0, plan_expired: true });
    expect(res.body.data.items.map((r: { id: string }) => r.id)).toEqual([c.id, b.id, a.id]);
  });

  it('filters by status, plan and a name search that ignores case', async () => {
    const { a, b, c } = await seed();
    const admin = await signInAdmin();
    const ids = async (qs: string) => (await admin.get(`/api/platform/agencies?${qs}`).expect(200)).body.data.items.map((r: { id: string }) => r.id);
    expect(await ids('status=suspended')).toEqual([c.id]);
    expect(await ids('status=active')).toEqual([b.id, a.id]);
    expect(await ids('plan=individual')).toEqual([c.id, b.id]);
    expect(await ids('q=himalayan')).toEqual([a.id]);
    expect(await ids('q=ESCAPES&status=active&plan=free')).toEqual([a.id]);
    expect(await ids('q=nothing-like-this')).toEqual([]);
  });

  it('treats search text as plain text, so brackets and dots cannot break or widen it', async () => {
    const { b } = await seed();
    const admin = await signInAdmin();
    expect((await admin.get('/api/platform/agencies?q=' + encodeURIComponent('(Goa)')).expect(200)).body.data.items.map((r: { id: string }) => r.id)).toEqual([b.id]);
    expect((await admin.get('/api/platform/agencies?q=' + encodeURIComponent('.*')).expect(200)).body.data.total).toBe(0);
    // A lone bracket is just a character: it finds the name that contains one, and does not error.
    expect((await admin.get('/api/platform/agencies?q=' + encodeURIComponent('(')).expect(200)).body.data.items.map((r: { id: string }) => r.id)).toEqual([b.id]);
  });

  it('pages the list', async () => {
    await seed();
    const admin = await signInAdmin();
    const p1 = (await admin.get('/api/platform/agencies?limit=2&page=1').expect(200)).body.data;
    const p2 = (await admin.get('/api/platform/agencies?limit=2&page=2').expect(200)).body.data;
    expect([p1.items.length, p2.items.length, p1.total, p2.total]).toEqual([2, 1, 3, 3]);
    expect(new Set([...p1.items, ...p2.items].map((r: { id: string }) => r.id)).size).toBe(3);
  });

  it('refuses a bad query', async () => {
    const admin = await signInAdmin();
    await admin.get('/api/platform/agencies?limit=1000').expect(400);
    await admin.get('/api/platform/agencies?status=gone').expect(400);
    await admin.get('/api/platform/agencies?plan=gold').expect(400);
    await admin.get('/api/platform/agencies?page=0').expect(400);
  });

  it('shows one agency with its recent history', async () => {
    const { a } = await seed();
    const admin = await signInAdmin();
    await admin.put(`/api/platform/agencies/${a.id}/plan`).send({ plan: 'individual', ends_at: inDays(30) }).expect(200);
    const res = await admin.get(`/api/platform/agencies/${a.id}`).expect(200);
    expect(res.body.data).toMatchObject({ id: a.id, name: 'Himalayan Escapes', members: 2, plan: 'individual' });
    expect(res.body.data.recent_audit).toHaveLength(1);
  });

  it('says not found for an agency that does not exist, or an id that is not an id', async () => {
    const admin = await signInAdmin();
    await admin.get('/api/platform/agencies/000000000000000000000000').expect(404);
    await admin.get('/api/platform/agencies/not-an-id').expect(404);
  });
});

describe('setting a plan by hand', () => {
  it('moves an agency to a paid plan until the end of the chosen day (India time)', async () => {
    const org = await makeAgency('Agency');
    const owner = (await personIn(app, org.id, 'owner', 1)).agent;
    const admin = await signInAdmin();
    const day = inDays(45);

    const res = await admin.put(`/api/platform/agencies/${org.id}/plan`).send({ plan: 'individual', ends_at: day }).expect(200);
    expect(res.body.data).toMatchObject({ plan: 'individual', plan_expired: false });
    // 23:59:59.999 in India is 18:29:59.999 UTC the same day.
    expect(res.body.data.plan_ends_at).toBe(`${day}T18:29:59.999Z`);

    // The agency sees it straight away, with no waiting.
    const info = (await owner.get('/api/settings/plan').expect(200)).body.data;
    expect(info.plan.key).toBe('individual');
    expect(info.expired).toBe(false);
    expect(info.days_left).toBeGreaterThanOrEqual(45);
  });

  it('puts an agency back on Free and forgets the end date, even if one is sent', async () => {
    const org = await makeAgency('Agency', { plan: 'individual', planEndsAt: new Date(Date.now() + 10 * 86_400_000) });
    const admin = await signInAdmin();
    const res = await admin.put(`/api/platform/agencies/${org.id}/plan`).send({ plan: 'free', ends_at: inDays(30) }).expect(200);
    expect(res.body.data).toMatchObject({ plan: 'free', plan_ends_at: null, plan_expired: false });
  });

  it('can extend the days of a paid plan', async () => {
    const org = await makeAgency('Agency', { plan: 'individual', planEndsAt: new Date(Date.now() + 5 * 86_400_000) });
    const admin = await signInAdmin();
    await admin.put(`/api/platform/agencies/${org.id}/plan`).send({ plan: 'individual', ends_at: inDays(95) }).expect(200);
    const entry = (await admin.get('/api/platform/audit').expect(200)).body.data.items[0];
    expect(entry.summary).toMatch(/^Individual: end date changed from .* to .*/);
  });

  it('a paid plan whose days have run out is flagged, and the agency is held to Free limits', async () => {
    const org = await makeAgency('Agency', { plan: 'enterprise', planEndsAt: new Date(Date.now() - 2 * 86_400_000) });
    const owner = (await personIn(app, org.id, 'owner', 1)).agent;
    const admin = await signInAdmin();
    const row = (await admin.get(`/api/platform/agencies/${org.id}`).expect(200)).body.data;
    expect(row).toMatchObject({ plan: 'enterprise', plan_expired: true });
    const info = (await owner.get('/api/settings/plan').expect(200)).body.data;
    expect(info).toMatchObject({ expired: true });
    expect(info.plan.key).toBe('free');
  });

  it('refuses what cannot be right and changes nothing', async () => {
    const org = await makeAgency('Agency');
    const admin = await signInAdmin();
    const put = (body: object) => admin.put(`/api/platform/agencies/${org.id}/plan`).send(body);
    await put({ plan: 'individual' }).expect(400); //                    paid days need an end date
    await put({ plan: 'individual', ends_at: null }).expect(400);
    await put({ plan: 'individual', ends_at: inDays(-1) }).expect(400); // in the past
    await put({ plan: 'individual', ends_at: '2030-02-31' }).expect(400); // no such day
    await put({ plan: 'individual', ends_at: '31/03/2030' }).expect(400); // wrong shape
    await put({ plan: 'gold', ends_at: inDays(10) }).expect(400);
    await put({ plan: 'individual', ends_at: inDays(10), extra: 1 }).expect(400);
    const after = (await admin.get(`/api/platform/agencies/${org.id}`).expect(200)).body.data;
    expect(after).toMatchObject({ plan: 'free', plan_ends_at: null, recent_audit: [] });
  });

  it('says not found for an unknown agency', async () => {
    const admin = await signInAdmin();
    await admin.put('/api/platform/agencies/000000000000000000000000/plan').send({ plan: 'free' }).expect(404);
  });
});

describe('suspending an agency', () => {
  it('stops its people on their next request, and reactivating lets them back in', async () => {
    const org = await makeAgency('Agency');
    const owner = (await personIn(app, org.id, 'owner', 1)).agent;
    const admin = await signInAdmin();
    await owner.get('/api/auth/me').expect(200);

    const res = await admin.post(`/api/platform/agencies/${org.id}/suspend`).send({ reason: 'Unpaid since March' }).expect(200);
    expect(res.body.data.status).toBe('suspended');
    const blocked = await owner.get('/api/auth/me').expect(403);
    expect(blocked.body.error.code).toBe('ORG_SUSPENDED');
    await owner.get('/api/leads').expect(403);

    const back = await admin.post(`/api/platform/agencies/${org.id}/reactivate`).send({}).expect(200);
    expect(back.body.data.status).toBe('active');
    await owner.get('/api/auth/me').expect(200);
  });

  it('keeps a suspended agency out of the other agencies and does not touch them', async () => {
    const a = await makeAgency('Agency A');
    const b = await makeAgency('Agency B');
    const ownerB = (await personIn(app, b.id, 'owner', 2)).agent;
    const admin = await signInAdmin();
    await admin.post(`/api/platform/agencies/${a.id}/suspend`).send({ reason: 'Abuse report' }).expect(200);
    await ownerB.get('/api/auth/me').expect(200);
  });

  it('needs a reason', async () => {
    const org = await makeAgency('Agency');
    const admin = await signInAdmin();
    await admin.post(`/api/platform/agencies/${org.id}/suspend`).send({}).expect(400);
    await admin.post(`/api/platform/agencies/${org.id}/suspend`).send({ reason: 'x' }).expect(400);
    expect((await admin.get(`/api/platform/agencies/${org.id}`).expect(200)).body.data.status).toBe('active');
  });

  it('will not suspend twice or reactivate an active agency', async () => {
    const org = await makeAgency('Agency');
    const admin = await signInAdmin();
    const res = await admin.post(`/api/platform/agencies/${org.id}/reactivate`).send({}).expect(409);
    expect(res.body.error.code).toBe('NOT_SUSPENDED');
    await admin.post(`/api/platform/agencies/${org.id}/suspend`).send({ reason: 'Chargeback' }).expect(200);
    const again = await admin.post(`/api/platform/agencies/${org.id}/suspend`).send({ reason: 'Chargeback' }).expect(409);
    expect(again.body.error.code).toBe('ALREADY_SUSPENDED');
    // Only the one real change was logged.
    expect((await admin.get('/api/platform/audit').expect(200)).body.data.total).toBe(1);
  });

  it('says not found for an unknown agency', async () => {
    const admin = await signInAdmin();
    await admin.post('/api/platform/agencies/000000000000000000000000/suspend').send({ reason: 'Because' }).expect(404);
    await admin.post('/api/platform/agencies/000000000000000000000000/reactivate').send({}).expect(404);
  });
});

describe('audit log', () => {
  it('records who did what to which agency, newest first, in plain words', async () => {
    const org = await makeAgency('Himal Trips');
    const admin = await signInAdmin();
    const day = inDays(60);
    await admin.put(`/api/platform/agencies/${org.id}/plan`).send({ plan: 'individual', ends_at: day }).expect(200);
    await admin.post(`/api/platform/agencies/${org.id}/suspend`).send({ reason: 'Payment bounced' }).expect(200);
    await admin.post(`/api/platform/agencies/${org.id}/reactivate`).send({ note: 'Paid by UPI' }).expect(200);

    const log = (await admin.get('/api/platform/audit').expect(200)).body.data;
    expect(log.total).toBe(3);
    expect(log.items.map((e: { action: string }) => e.action)).toEqual(['reactivated', 'suspended', 'plan_changed']);
    expect(log.items[0]).toMatchObject({ by: ADMIN, org_id: org.id, org_name: 'Himal Trips', summary: 'Reactivated', note: 'Paid by UPI' });
    expect(log.items[1]).toMatchObject({ summary: 'Suspended', note: 'Payment bounced' });
    expect(log.items[2].summary).toMatch(/^Free to Individual until \d{1,2} \w{3} \d{4}$/);
    expect(typeof log.items[2].at).toBe('string');
  });

  it('names the admin who acted', async () => {
    const org = await makeAgency('Agency');
    const second = await signInAdmin(OTHER_ADMIN);
    await second.post(`/api/platform/agencies/${org.id}/suspend`).send({ reason: 'Reported' }).expect(200);
    expect((await second.get('/api/platform/audit').expect(200)).body.data.items[0].by).toBe(OTHER_ADMIN);
  });

  it('filters by agency and pages', async () => {
    const a = await makeAgency('Agency A');
    const b = await makeAgency('Agency B');
    const admin = await signInAdmin();
    for (let i = 0; i < 3; i++) {
      await admin.post(`/api/platform/agencies/${a.id}/suspend`).send({ reason: 'Round ' + i }).expect(200);
      await admin.post(`/api/platform/agencies/${a.id}/reactivate`).send({}).expect(200);
    }
    await admin.post(`/api/platform/agencies/${b.id}/suspend`).send({ reason: 'Once' }).expect(200);

    expect((await admin.get('/api/platform/audit').expect(200)).body.data.total).toBe(7);
    const onlyA = (await admin.get(`/api/platform/audit?org_id=${a.id}&limit=4&page=2`).expect(200)).body.data;
    expect(onlyA).toMatchObject({ total: 6, page: 2, limit: 4 });
    expect(onlyA.items).toHaveLength(2);
    expect((await admin.get('/api/platform/audit?org_id=not-an-id').expect(200)).body.data.total).toBe(0);
    await admin.get('/api/platform/audit?limit=500').expect(400);
  });

  it('keeps the agency name as it was, and outlives the agency', async () => {
    const org = await makeAgency('Before Rename');
    const admin = await signInAdmin();
    await admin.post(`/api/platform/agencies/${org.id}/suspend`).send({ reason: 'Test' }).expect(200);
    await OrganizationModel.updateOne({ _id: org.id }, { $set: { name: 'After Rename' } });
    await OrganizationModel.deleteOne({ _id: org.id });
    const log = (await admin.get('/api/platform/audit').expect(200)).body.data;
    expect(log.items[0].org_name).toBe('Before Rename');
    expect(await AuditLogModel.countDocuments()).toBe(1);
  });

  it('is never changed by a request that fails', async () => {
    const org = await makeAgency('Agency');
    const admin = await signInAdmin();
    await admin.put(`/api/platform/agencies/${org.id}/plan`).send({ plan: 'individual' }).expect(400);
    await admin.post(`/api/platform/agencies/${org.id}/suspend`).send({}).expect(400);
    await admin.put('/api/platform/agencies/000000000000000000000000/plan').send({ plan: 'free' }).expect(404);
    expect(await AuditLogModel.countDocuments()).toBe(0);
  });
});
