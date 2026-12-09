import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '@/app';
import { MemoryOtpSender } from '@/modules/identity/application/testing/fakes';
import { OtpModel as Otp } from '@/modules/identity/infrastructure/otp.schema';
import { signSession, signTicket } from './helpers';
import { MembershipModel as Membership } from '@/modules/identity/infrastructure/membership.schema';
import { OrganizationModel as Organization } from '@/modules/organizations/infrastructure/organization.schema';
import { UserModel as User } from '@/modules/identity/infrastructure/user.schema';
import { withTenant } from '@/shared/tenant/context';

const sender = new MemoryOtpSender();
const app = createApp({ otpSender: sender });

beforeEach(async () => {
  sender.sent.clear();
  await Promise.all([
    Organization.deleteMany({}),
    User.deleteMany({}),
    Otp.deleteMany({}),
    Membership.deleteMany({}).setOptions({ skipTenant: true }),
  ]);
});

const loginCode = async (phone: string) => {
  await Otp.deleteMany({}); // skip the resend cooldown
  await request(app).post('/api/auth/otp/request').send({ phone }).expect(200);
  return sender.sent.get(`+91${phone}`)!;
};

const signUp = async (phone: string, agency: string) => {
  const agent = request.agent(app);
  const code = await loginCode(phone);
  const v = await agent.post('/api/auth/otp/verify').send({ phone, code }).expect(200);
  await agent.post('/api/auth/register').send({ ticket: v.body.data.ticket, agency_name: agency }).expect(201);
  return agent;
};

describe('input validation', () => {
  it('rejects a bad phone number with a clear 400', async () => {
    const res = await request(app).post('/api/auth/otp/request').send({ phone: '12345' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('rejects a missing body, a non-6-digit code and a too-short agency name', async () => {
    await request(app).post('/api/auth/otp/request').send({}).expect(400);
    await request(app).post('/api/auth/otp/verify').send({ phone: '9876543210', code: '12ab56' }).expect(400);
    const ticket = await signTicket('signup', { phone: '+919876543210' });
    await request(app).post('/api/auth/register').send({ ticket, agency_name: 'A' }).expect(400);
  });

  it('never leaks internals in error bodies', async () => {
    const res = await request(app).post('/api/auth/otp/verify').send({ phone: '9876543210', code: '000000' });
    expect(JSON.stringify(res.body)).not.toMatch(/stack|mongo|node_modules|at .*\(/i);
    expect(res.body.error.request_id).toBeTruthy();
  });
});

describe('sign-up abuse', () => {
  it('rejects register with a made-up or wrong-purpose ticket', async () => {
    await request(app).post('/api/auth/register').send({ ticket: 'a'.repeat(40), agency_name: 'Fake Co' }).expect(401);
    const wrong = await signTicket('choose_org', { user: 'abc' });
    await request(app).post('/api/auth/register').send({ ticket: wrong, agency_name: 'Fake Co' }).expect(401);
    expect(await Organization.countDocuments()).toBe(0);
  });

  it('does not create a half-made agency when sign-up fails midway', async () => {
    await User.create({ phone_e164: '+919876543210', status: 'disabled' });
    const ticket = await signTicket('signup', { phone: '+919876543210' });
    const res = await request(app).post('/api/auth/register').send({ ticket, agency_name: 'Ghost Co' });
    expect(res.status).toBe(403);
    expect(await Organization.countDocuments()).toBe(0);
    expect(await Membership.countDocuments().setOptions({ skipTenant: true })).toBe(0);
  });

  it('a disabled person cannot log in', async () => {
    await signUp('9876543210', 'Disabled Co');
    await User.updateMany({}, { status: 'disabled' });
    const code = await loginCode('9876543210');
    const res = await request(app).post('/api/auth/otp/verify').send({ phone: '9876543210', code });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_DISABLED');
  });

  it('a disabled person with an old session is cut off', async () => {
    const agent = await signUp('9876543210', 'Cut Off Co');
    await agent.get('/api/auth/me').expect(200);
    await User.updateMany({}, { status: 'disabled' });
    await agent.get('/api/auth/me').expect(401);
  });
});

describe('choosing an agency', () => {
  it('cannot choose an agency you do not belong to', async () => {
    await signUp('9876543210', 'Mine');
    await signUp('9123456780', 'Not Mine');
    const me = await User.findOne({ phone_e164: '+919876543210' });
    const other = await Organization.findOne({ name: 'Not Mine' });
    const ticket = await signTicket('choose_org', { user: String(me!._id) });
    const res = await request(app).post('/api/auth/select-org').send({ ticket, org_id: String(other!._id) });
    expect(res.status).toBe(403);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('cannot choose an agency with a signup ticket, or a malformed id', async () => {
    const ticket = await signTicket('signup', { phone: '+919876543210' });
    await request(app).post('/api/auth/select-org').send({ ticket, org_id: '0'.repeat(24) }).expect(401);
    const good = await signTicket('choose_org', { user: '0'.repeat(24) });
    await request(app).post('/api/auth/select-org').send({ ticket: good, org_id: 'not-an-id' }).expect(400);
  });

  it('cannot choose a suspended agency', async () => {
    await signUp('9876543210', 'Paused Co');
    const me = await User.findOne({ phone_e164: '+919876543210' });
    const org = await Organization.findOne({ name: 'Paused Co' });
    await Organization.updateOne({ _id: org!._id }, { status: 'suspended' });
    const ticket = await signTicket('choose_org', { user: String(me!._id) });
    await request(app).post('/api/auth/select-org').send({ ticket, org_id: String(org!._id) }).expect(403);
  });
});

describe('sessions and agencies', () => {
  it('a valid token for an agency the person is not in gets nothing', async () => {
    await signUp('9876543210', 'Agency A');
    await signUp('9123456780', 'Agency B');
    const a = await User.findOne({ phone_e164: '+919876543210' });
    const orgB = await Organization.findOne({ name: 'Agency B' });
    const forged = await signSession({ userId: String(a!._id), orgId: String(orgB!._id) });
    await request(app).get('/api/team/members').set('Cookie', `session=${forged}`).expect(401);
  });

  it('a session for a deleted person is refused', async () => {
    const agent = await signUp('9876543210', 'Deleted Co');
    await User.deleteMany({});
    await agent.get('/api/auth/me').expect(401);
  });

  it('the same person has a different role in each agency', async () => {
    await signUp('9876543210', 'First');
    await signUp('9123456780', 'Second');
    const user = await User.findOne({ phone_e164: '+919876543210' });
    const second = await Organization.findOne({ name: 'Second' });
    await withTenant(second!._id, () => Membership.create({ user_id: user!._id, role_key: 'accounts' }));

    const memberships = await Membership.find({ user_id: user!._id }).setOptions({ skipTenant: true });
    expect(memberships.map((m) => m.role_key).sort()).toEqual(['accounts', 'owner']);
  });

  it('one person cannot join the same agency twice', async () => {
    await signUp('9876543210', 'Dup Co');
    const user = await User.findOne({ phone_e164: '+919876543210' });
    const org = await Organization.findOne({ name: 'Dup Co' });
    await expect(
      withTenant(org!._id, () => Membership.create({ user_id: user!._id, role_key: 'sales' })),
    ).rejects.toThrow(/duplicate key|E11000/);
  });
});

describe('basic http behaviour', () => {
  it('unknown routes return a JSON 404', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('protected routes say 401, not 500, with no session', async () => {
    await request(app).get('/api/team/members').expect(401);
    await request(app).get('/api/auth/me').expect(401);
  });

  it('only allows the configured web origin through CORS', async () => {
    const ok = await request(app).get('/api/health').set('Origin', 'http://localhost:3000');
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    const bad = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });
});
