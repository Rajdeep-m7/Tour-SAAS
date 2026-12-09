import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { signSession, signTicket, verifySession, verifyTicket } from '@/modules/auth/tokens';

const secret = new TextEncoder().encode(process.env.JWT_SECRET!);
const forge = (claims: Record<string, unknown>, opts: { key?: Uint8Array; exp?: string | number; iss?: string } = {}) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(opts.iss ?? 'toursaas')
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? '1h')
    .sign(opts.key ?? secret);

describe('session tokens', () => {
  it('round-trips the person and agency', async () => {
    const token = await signSession({ userId: 'u1', orgId: 'o1' });
    expect(await verifySession(token)).toEqual({ userId: 'u1', orgId: 'o1' });
  });

  it('rejects garbage, an empty string and a truncated token', async () => {
    await expect(verifySession('nope')).rejects.toThrow();
    await expect(verifySession('')).rejects.toThrow();
    const token = await signSession({ userId: 'u1', orgId: 'o1' });
    await expect(verifySession(token.slice(0, -4))).rejects.toThrow();
  });

  it('rejects a token with a changed agency (tampered payload)', async () => {
    const token = await signSession({ userId: 'u1', orgId: 'o1' });
    const [h, , s] = token.split('.');
    const payload = Buffer.from(JSON.stringify({ sub: 'u1', org: 'o2', purpose: 'session', iss: 'toursaas', exp: 9999999999 })).toString('base64url');
    await expect(verifySession(`${h}.${payload}.${s}`)).rejects.toThrow();
  });

  it('rejects a token signed with a different secret', async () => {
    const t = await forge({ sub: 'u1', org: 'o1', purpose: 'session' }, { key: new TextEncoder().encode('y'.repeat(40)) });
    await expect(verifySession(t)).rejects.toThrow();
  });

  it('rejects an expired token', async () => {
    const t = await forge({ sub: 'u1', org: 'o1', purpose: 'session' }, { exp: Math.floor(Date.now() / 1000) - 60 });
    await expect(verifySession(t)).rejects.toThrow();
  });

  it('rejects a token from another issuer', async () => {
    const t = await forge({ sub: 'u1', org: 'o1', purpose: 'session' }, { iss: 'someone-else' });
    await expect(verifySession(t)).rejects.toThrow();
  });

  it('rejects an unsigned (alg none) token', async () => {
    const b = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const t = `${b({ alg: 'none', typ: 'JWT' })}.${b({ sub: 'u1', org: 'o1', purpose: 'session', iss: 'toursaas', exp: 9999999999 })}.`;
    await expect(verifySession(t)).rejects.toThrow();
  });

  it('rejects a session token that is missing the agency', async () => {
    const t = await forge({ sub: 'u1', purpose: 'session' });
    await expect(verifySession(t)).rejects.toThrow();
  });
});

describe('tickets are single-purpose', () => {
  it('a signup ticket is not a session, and a session is not a ticket', async () => {
    const ticket = await signTicket('signup', { phone: '+919876543210' });
    await expect(verifySession(ticket)).rejects.toThrow();
    const session = await signSession({ userId: 'u1', orgId: 'o1' });
    await expect(verifyTicket(session, 'signup')).rejects.toThrow();
    await expect(verifyTicket(session, 'choose_org')).rejects.toThrow();
  });

  it('a signup ticket cannot be used as a choose-agency ticket', async () => {
    const ticket = await signTicket('signup', { phone: '+919876543210' });
    await expect(verifyTicket(ticket, 'choose_org')).rejects.toThrow();
    expect((await verifyTicket(ticket, 'signup')).phone).toBe('+919876543210');
  });

  it('a ticket lasts minutes, not days', async () => {
    const ticket = await signTicket('signup', { phone: '+919876543210' });
    const exp = JSON.parse(Buffer.from(ticket.split('.')[1]!, 'base64url').toString()).exp as number;
    expect(exp - Math.floor(Date.now() / 1000)).toBeLessThanOrEqual(15 * 60);
  });
});
