import { beforeEach, describe, expect, it } from 'vitest';
import type { AppError } from '@/shared/errors/AppError';
import {
  FakeHasher,
  FakeMemberships,
  FakeOrganizations,
  FakeOtps,
  FakeTokens,
  FakeUsers,
  MemoryOtpSender,
} from '../testing/fakes';
import { SessionStarter } from '../services/sessionStarter';
import { ChooseAgencyUseCase } from './chooseAgency.usecase';
import { CompleteLoginUseCase, MAX_OTP_ATTEMPTS } from './completeLogin.usecase';
import { ListMembersUseCase } from './listMembers.usecase';
import { RegisterAgencyUseCase } from './registerAgency.usecase';
import { OTP_RESEND_COOLDOWN_MS, OTP_TTL_MS, RequestOtpUseCase } from './requestOtp.usecase';
import { ResolveSessionUseCase } from './resolveSession.usecase';

const PHONE = '+919876543210';
let clock = new Date('2027-01-01T10:00:00Z');
const now = () => clock;

let users: FakeUsers, memberships: FakeMemberships, otps: FakeOtps, orgs: FakeOrganizations;
let tokens: FakeTokens, hasher: FakeHasher, sender: MemoryOtpSender, sessions: SessionStarter;

const requestOtp = () => new RequestOtpUseCase(otps, hasher, sender, now, () => '123456');
const login = () => new CompleteLoginUseCase(otps, hasher, users, memberships, orgs, tokens, sessions, now);
const register = () => new RegisterAgencyUseCase(tokens, orgs, users, memberships, sessions);

beforeEach(() => {
  clock = new Date('2027-01-01T10:00:00Z');
  users = new FakeUsers();
  memberships = new FakeMemberships();
  otps = new FakeOtps();
  orgs = new FakeOrganizations();
  tokens = new FakeTokens();
  hasher = new FakeHasher();
  sender = new MemoryOtpSender();
  sessions = new SessionStarter(users, tokens, now);
});

const code = async (e: Promise<unknown>) => (await e.then(() => null, (x: AppError) => x))?.code;

describe('RequestOtpUseCase', () => {
  it('sends a code and stores only its hash', async () => {
    await requestOtp().execute(PHONE);
    expect(sender.sent.get(PHONE)).toBe('123456');
    const row = otps.rows.get(PHONE)!;
    expect(row.codeHash).not.toBe('123456');
    expect(row.codeHash).toBe(hasher.hash(PHONE, '123456'));
    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBe(OTP_TTL_MS);
  });

  it('refuses a second request inside the cooldown, allows it after', async () => {
    await requestOtp().execute(PHONE);
    expect(await code(requestOtp().execute(PHONE))).toBe('OTP_COOLDOWN');
    clock = new Date(clock.getTime() + OTP_RESEND_COOLDOWN_MS);
    await expect(requestOtp().execute(PHONE)).resolves.toBeUndefined();
  });
});

describe('CompleteLoginUseCase', () => {
  beforeEach(async () => requestOtp().execute(PHONE));

  it('a new number gets a signup ticket and no session', async () => {
    const r = await login().execute(PHONE, '123456');
    expect(r.body.status).toBe('needs_signup');
    expect(r.sessionToken).toBeUndefined();
  });

  it('a wrong code is refused, and a right code works once only', async () => {
    expect(await code(login().execute(PHONE, '000000'))).toBe('INVALID_CODE');
    await login().execute(PHONE, '123456');
    expect(await code(login().execute(PHONE, '123456'))).toBe('INVALID_CODE');
  });

  it('locks after the attempt limit, even for the right code', async () => {
    for (let i = 0; i < MAX_OTP_ATTEMPTS; i++) await code(login().execute(PHONE, '000000'));
    expect(await code(login().execute(PHONE, '123456'))).toBe('INVALID_CODE');
  });

  it('an expired code is refused', async () => {
    clock = new Date(clock.getTime() + OTP_TTL_MS + 1);
    expect(await code(login().execute(PHONE, '123456'))).toBe('INVALID_CODE');
  });

  it('one agency signs in directly; several ask which one', async () => {
    const a = await orgs.create('A');
    const b = await orgs.create('B');
    const user = await users.upsertByPhone(PHONE);
    await memberships.create({ orgId: a.id, userId: user.id, role: 'owner' });
    expect((await login().execute(PHONE, '123456')).body.status).toBe('signed_in');

    await requestOtp().execute(PHONE.replace('3210', '3211')); // different number: unrelated
    await memberships.create({ orgId: b.id, userId: user.id, role: 'sales' });
    clock = new Date(clock.getTime() + OTP_RESEND_COOLDOWN_MS);
    await requestOtp().execute(PHONE);
    const r = await login().execute(PHONE, '123456');
    expect(r.body.status).toBe('choose_org');
  });

  it('a suspended agency does not count as somewhere to sign in', async () => {
    const a = await orgs.create('A');
    a.status = 'suspended';
    const user = await users.upsertByPhone(PHONE);
    await memberships.create({ orgId: a.id, userId: user.id, role: 'owner' });
    expect((await login().execute(PHONE, '123456')).body.status).toBe('needs_signup');
  });

  it('a disabled person is refused', async () => {
    const user = await users.upsertByPhone(PHONE);
    user.status = 'disabled';
    expect(await code(login().execute(PHONE, '123456'))).toBe('ACCOUNT_DISABLED');
  });
});

describe('RegisterAgencyUseCase', () => {
  it('creates the agency, the person and an owner membership, and starts a session', async () => {
    const ticket = await tokens.signTicket('signup', { phone: PHONE });
    const { sessionToken } = await register().execute(ticket, 'Himalaya');
    expect(orgs.rows).toHaveLength(1);
    expect(memberships.rows[0]).toMatchObject({ role: 'owner', orgId: orgs.rows[0]!.id });
    expect(sessionToken).toContain(orgs.rows[0]!.id);
    expect(users.loggedIn).toHaveLength(1);
  });

  it('undoes the agency if a later step fails, leaving nothing half-made', async () => {
    memberships.failNextCreate = true;
    const ticket = await tokens.signTicket('signup', { phone: PHONE });
    await expect(register().execute(ticket, 'Ghost')).rejects.toThrow('boom');
    expect(orgs.rows).toHaveLength(0);
    expect(memberships.rows).toHaveLength(0);
  });

  it('refuses a disabled person and leaves no agency behind', async () => {
    (await users.upsertByPhone(PHONE)).status = 'disabled';
    const ticket = await tokens.signTicket('signup', { phone: PHONE });
    expect(await code(register().execute(ticket, 'Nope'))).toBe('ACCOUNT_DISABLED');
    expect(orgs.rows).toHaveLength(0);
  });

  it('refuses a ticket made for another purpose', async () => {
    const wrong = await tokens.signTicket('choose_org', { user: 'x' });
    await expect(register().execute(wrong, 'Nope')).rejects.toThrow();
    expect(orgs.rows).toHaveLength(0);
  });
});

describe('ChooseAgencyUseCase', () => {
  const choose = () => new ChooseAgencyUseCase(tokens, memberships, orgs, sessions);

  it('lets a member pick their agency', async () => {
    const o = await orgs.create('A');
    const u = await users.upsertByPhone(PHONE);
    await memberships.create({ orgId: o.id, userId: u.id, role: 'sales' });
    const ticket = await tokens.signTicket('choose_org', { user: u.id });
    expect((await choose().execute(ticket, o.id)).sessionToken).toContain(o.id);
  });

  it('refuses an agency the person is not in, or a suspended one', async () => {
    const mine = await orgs.create('Mine');
    const other = await orgs.create('Other');
    const u = await users.upsertByPhone(PHONE);
    await memberships.create({ orgId: mine.id, userId: u.id, role: 'owner' });
    const ticket = await tokens.signTicket('choose_org', { user: u.id });
    expect(await code(choose().execute(ticket, other.id))).toBe('FORBIDDEN');
    mine.status = 'suspended';
    expect(await code(choose().execute(ticket, mine.id))).toBe('FORBIDDEN');
  });
});

describe('ResolveSessionUseCase', () => {
  const resolve = () => new ResolveSessionUseCase(tokens, users, orgs, memberships);
  let token: string;
  let orgId: string;
  let userId: string;

  beforeEach(async () => {
    orgId = (await orgs.create('A')).id;
    userId = (await users.upsertByPhone(PHONE)).id;
    await memberships.create({ orgId, userId, role: 'accounts' });
    token = await tokens.signSession({ userId, orgId });
  });

  it('returns who is calling, with their role in that agency', async () => {
    expect(await resolve().execute(token)).toEqual({ userId, orgId, role: 'accounts' });
  });

  it('is re-checked every time: suspended agency, disabled person, removed member', async () => {
    orgs.rows[0]!.status = 'suspended';
    expect(await code(resolve().execute(token))).toBe('ORG_SUSPENDED');
    orgs.rows[0]!.status = 'active';
    users.rows[0]!.status = 'disabled';
    expect(await code(resolve().execute(token))).toBe('UNAUTHORIZED');
    users.rows[0]!.status = 'active';
    memberships.rows[0]!.status = 'disabled';
    expect(await code(resolve().execute(token))).toBe('UNAUTHORIZED');
  });

  it('a session for an agency the person is not in is refused', async () => {
    const other = await orgs.create('B');
    const forged = await tokens.signSession({ userId, orgId: other.id });
    expect(await code(resolve().execute(forged))).toBe('UNAUTHORIZED');
  });
});

describe('ListMembersUseCase', () => {
  it('lists the current agency only, with phone numbers', async () => {
    const a = await orgs.create('A');
    const b = await orgs.create('B');
    const u1 = await users.upsertByPhone(PHONE);
    const u2 = await users.upsertByPhone('+919123456780');
    await memberships.create({ orgId: a.id, userId: u1.id, role: 'owner' });
    await memberships.create({ orgId: b.id, userId: u2.id, role: 'owner' });
    memberships.currentOrgId = a.id;
    const list = await new ListMembersUseCase(memberships, users).execute();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ phone: PHONE, role: 'owner' });
  });
});
