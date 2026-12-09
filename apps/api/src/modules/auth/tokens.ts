import { SignJWT, jwtVerify } from 'jose';
import { env } from '@/config/env';
import { unauthorized } from '@/shared/errors';

const key = new TextEncoder().encode(env.JWT_SECRET);
const ISSUER = 'toursaas';

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const TICKET_TTL_SECONDS = 15 * 60;

export interface SessionClaims {
  userId: string;
  orgId: string;
}

const sign = (purpose: string, claims: Record<string, string>, ttlSeconds: number) =>
  new SignJWT({ ...claims, purpose })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(key);

const verify = async (token: string, purpose: string) => {
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'], issuer: ISSUER });
    // A token made for one purpose can never be used for another.
    if (payload.purpose !== purpose) throw new Error('wrong purpose');
    return payload;
  } catch {
    throw unauthorized('Session expired. Please sign in again', 'INVALID_TOKEN');
  }
};

export const signSession = (c: SessionClaims) =>
  sign('session', { sub: c.userId, org: c.orgId }, SESSION_TTL_SECONDS);

export const verifySession = async (token: string): Promise<SessionClaims> => {
  const p = await verify(token, 'session');
  if (typeof p.sub !== 'string' || typeof p.org !== 'string') throw unauthorized();
  return { userId: p.sub, orgId: p.org };
};

/** Short-lived proof that a code was verified, used for the next step (signup or choosing). */
export const signTicket = (purpose: 'signup' | 'choose_org', claims: Record<string, string>) =>
  sign(purpose, claims, TICKET_TTL_SECONDS);

export const verifyTicket = async (token: string, purpose: 'signup' | 'choose_org') => {
  const p = await verify(token, purpose);
  return p as typeof p & { phone?: string; user?: string };
};
