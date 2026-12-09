import request from 'supertest';
import mongoose from 'mongoose';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '@/app';
import { MemoryOtpSender } from '@/modules/identity/application/testing/fakes';
import { OtpModel as Otp } from '@/modules/identity/infrastructure/otp.schema';
import { MembershipModel as Membership } from '@/modules/identity/infrastructure/membership.schema';
import { OrganizationModel as Organization } from '@/modules/organizations/infrastructure/organization.schema';
import { UserModel as User } from '@/modules/identity/infrastructure/user.schema';
import { withTenant } from '@/shared/tenant/context';
import { normalizePhone } from '@/modules/identity/domain/phone.rules';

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

/** Walks request code -> verify -> (register) and returns a logged-in agent. */
const signUp = async (phone: string, agency: string) => {
  const agent = request.agent(app);
  await agent.post('/api/auth/otp/request').send({ phone }).expect(200);
  const code = sender.sent.get(normalizePhone(phone))!;
  const verified = await agent.post('/api/auth/otp/verify').send({ phone, code }).expect(200);
  expect(verified.body.data.status).toBe('needs_signup');
  await agent.post('/api/auth/register').send({ ticket: verified.body.data.ticket, agency_name: agency }).expect(201);
  return agent;
};

describe('phone numbers', () => {
  it('normalises the ways people type a number', () => {
    for (const v of ['9876543210', '+91 98765 43210', '919876543210', '09876543210', '98765-43210']) {
      expect(normalizePhone(v)).toBe('+919876543210');
    }
    expect(normalizePhone('+14155552671')).toBe('+14155552671');
  });
  it('rejects bad numbers', () => {
    for (const v of ['12345', '5876543210', 'abcdefghij', '+91 12345 67890']) {
      expect(() => normalizePhone(v)).toThrow();
    }
  });
});

describe('sign up and sign in', () => {
  it('a new number signs up, becomes owner, and can read /me', async () => {
    const agent = await signUp('9876543210', 'Himalaya Escapes');
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.data.role).toBe('owner');
    expect(me.body.data.org.name).toBe('Himalaya Escapes');
    expect(me.body.data.org.plan).toBe('free');
    expect(me.body.data.user.phone).toBe('+919876543210');
  });

  it('signs in again with the same number and skips signup', async () => {
    await signUp('9876543210', 'Himalaya Escapes');
    const agent = request.agent(app);
    sender.sent.clear();
    // The resend cooldown is cleared here, as a minute would have passed.
    await Otp.deleteMany({});
    await agent.post('/api/auth/otp/request').send({ phone: '9876543210' }).expect(200);
    const code = sender.sent.get('+919876543210')!;
    const res = await agent.post('/api/auth/otp/verify').send({ phone: '9876543210', code }).expect(200);
    expect(res.body.data.status).toBe('signed_in');
    await agent.get('/api/auth/me').expect(200);
  });

  it('same agency name twice makes two separate agencies', async () => {
    await signUp('9876543210', 'Same Name');
    await signUp('9123456780', 'Same Name');
    expect(await Organization.countDocuments()).toBe(2);
  });

  it('lets a person in several agencies choose one', async () => {
    const owner = await signUp('9876543210', 'First Agency');
    const second = await signUp('9123456780', 'Second Agency');
    // Add the first person to the second agency as sales.
    const user = await User.findOne({ phone_e164: '+919876543210' });
    const org2 = await Organization.findOne({ name: 'Second Agency' });
    await withTenant(org2!._id, () => Membership.create({ user_id: user!._id, role_key: 'sales' }));
    void owner;
    void second;

    const agent = request.agent(app);
    await Otp.deleteMany({});
    await agent.post('/api/auth/otp/request').send({ phone: '9876543210' }).expect(200);
    const res = await agent
      .post('/api/auth/otp/verify')
      .send({ phone: '9876543210', code: sender.sent.get('+919876543210') })
      .expect(200);
    expect(res.body.data.status).toBe('choose_org');
    expect(res.body.data.orgs).toHaveLength(2);
    await agent.get('/api/auth/me').expect(401); // no session until a choice is made
    await agent
      .post('/api/auth/select-org')
      .send({ ticket: res.body.data.ticket, org_id: String(org2!._id) })
      .expect(200);
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.data.role).toBe('sales');
  });
});

describe('login code safety', () => {
  it('stores only a hash, never the code', async () => {
    await request(app).post('/api/auth/otp/request').send({ phone: '9876543210' }).expect(200);
    const code = sender.sent.get('+919876543210')!;
    const row = await Otp.findOne({ phone_e164: '+919876543210' }).lean();
    expect(JSON.stringify(row)).not.toContain(code);
  });

  it('makes people wait before asking for another code', async () => {
    await request(app).post('/api/auth/otp/request').send({ phone: '9876543210' }).expect(200);
    const again = await request(app).post('/api/auth/otp/request').send({ phone: '9876543210' });
    expect(again.status).toBe(429);
    expect(again.body.error.code).toBe('OTP_COOLDOWN');
  });

  it('locks after 5 wrong tries, even if the right code comes next', async () => {
    await request(app).post('/api/auth/otp/request').send({ phone: '9876543210' }).expect(200);
    const good = sender.sent.get('+919876543210')!;
    const wrong = good === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/auth/otp/verify').send({ phone: '9876543210', code: wrong }).expect(400);
    }
    const res = await request(app).post('/api/auth/otp/verify').send({ phone: '9876543210', code: good });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_CODE');
  });

  it('a code works only once', async () => {
    await request(app).post('/api/auth/otp/request').send({ phone: '9876543210' }).expect(200);
    const code = sender.sent.get('+919876543210')!;
    await request(app).post('/api/auth/otp/verify').send({ phone: '9876543210', code }).expect(200);
    await request(app).post('/api/auth/otp/verify').send({ phone: '9876543210', code }).expect(400);
  });

  it('parallel guesses cannot beat the attempt limit', async () => {
    await request(app).post('/api/auth/otp/request').send({ phone: '9876543210' }).expect(200);
    const good = sender.sent.get('+919876543210')!;
    const wrong = good === '000000' ? '111111' : '000000';
    await Promise.all(
      Array.from({ length: 12 }, () => request(app).post('/api/auth/otp/verify').send({ phone: '9876543210', code: wrong })),
    );
    const row = await Otp.findOne({ phone_e164: '+919876543210' }).lean();
    expect(row?.attempts).toBe(5);
  });
});

describe('sessions', () => {
  it('rejects no cookie, a forged cookie, and a ticket used as a session', async () => {
    await request(app).get('/api/auth/me').expect(401);
    await request(app).get('/api/auth/me').set('Cookie', 'session=not-a-token').expect(401);

    await request(app).post('/api/auth/otp/request').send({ phone: '9876543210' }).expect(200);
    const verified = await request(app)
      .post('/api/auth/otp/verify')
      .send({ phone: '9876543210', code: sender.sent.get('+919876543210') })
      .expect(200);
    const ticket = verified.body.data.ticket as string;
    await request(app).get('/api/auth/me').set('Cookie', `session=${ticket}`).expect(401);
  });

  it('the session cookie is httpOnly', async () => {
    await request(app).post('/api/auth/otp/request').send({ phone: '9876543210' }).expect(200);
    const v = await request(app)
      .post('/api/auth/otp/verify')
      .send({ phone: '9876543210', code: sender.sent.get('+919876543210') });
    const reg = await request(app).post('/api/auth/register').send({ ticket: v.body.data.ticket, agency_name: 'Cookie Co' });
    const cookie = String(reg.headers['set-cookie']);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it('stops working at once when the person is removed or the agency is suspended', async () => {
    const agent = await signUp('9876543210', 'Gone Co');
    await agent.get('/api/auth/me').expect(200);
    await Organization.updateMany({}, { status: 'suspended' });
    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORG_SUSPENDED');
    await Organization.updateMany({}, { status: 'active' });
    await Membership.updateMany({}, { status: 'disabled' }).setOptions({ skipTenant: true });
    await agent.get('/api/auth/me').expect(401);
  });

  it('logout clears the session', async () => {
    const agent = await signUp('9876543210', 'Bye Co');
    await agent.post('/api/auth/logout').expect(200);
    await agent.get('/api/auth/me').expect(401);
  });
});

describe('agencies cannot see each other', () => {
  it('the team list shows only your own agency', async () => {
    const a = await signUp('9876543210', 'Agency A');
    const b = await signUp('9123456780', 'Agency B');
    const listA = await a.get('/api/team/members').expect(200);
    const listB = await b.get('/api/team/members').expect(200);
    expect(listA.body.data).toHaveLength(1);
    expect(listA.body.data[0].phone).toBe('+919876543210');
    expect(listB.body.data).toHaveLength(1);
    expect(listB.body.data[0].phone).toBe('+919123456780');
  });

  it('roles are enforced: sales cannot read the team, owner can', async () => {
    const owner = await signUp('9876543210', 'Perm Co');
    const org = await Organization.findOne({ name: 'Perm Co' });
    const sales = await User.create({ phone_e164: '+919000000001' });
    await withTenant(org!._id, () => Membership.create({ user_id: sales._id, role_key: 'sales' }));

    const agent = request.agent(app);
    await agent.post('/api/auth/otp/request').send({ phone: '9000000001' }).expect(200);
    await agent
      .post('/api/auth/otp/verify')
      .send({ phone: '9000000001', code: sender.sent.get('+919000000001') })
      .expect(200);
    const denied = await agent.get('/api/team/members');
    expect(denied.status).toBe(403);
    await owner.get('/api/team/members').expect(200);
  });
});

describe('request ids', () => {
  it('keeps a clean caller id and replaces a hostile one', async () => {
    const ok = await request(app).get('/api/health').set('x-request-id', 'abc12345-trace');
    expect(ok.headers['x-request-id']).toBe('abc12345-trace');
    const bad = await request(app).get('/api/health').set('x-request-id', 'a'.repeat(200));
    expect(bad.headers['x-request-id']).not.toContain('aaaaaaaa');
    expect(bad.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('database', () => {
  it('is the test database', () => {
    expect(mongoose.connection.name).toBe('toursaas_test');
  });
});
