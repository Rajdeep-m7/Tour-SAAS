import { SignJWT, jwtVerify } from 'jose';
import { AppError } from '@/shared/errors/AppError';
import type { SessionClaims, TicketPurpose, TokenSignerPort } from '../domain/tokenSigner.port';

const ISSUER = 'toursaas';
const TICKET_TTL_SECONDS = 15 * 60;

export class JoseTokenSigner implements TokenSignerPort {
  readonly sessionTtlSeconds = 7 * 24 * 60 * 60;
  private readonly key: Uint8Array;

  constructor(secret: string) {
    this.key = new TextEncoder().encode(secret);
  }

  private sign(purpose: string, claims: Record<string, string>, ttlSeconds: number): Promise<string> {
    return new SignJWT({ ...claims, purpose })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(ISSUER)
      .setIssuedAt()
      .setExpirationTime(`${ttlSeconds}s`)
      .sign(this.key);
  }

  private async verify(token: string, purpose: string) {
    try {
      const { payload } = await jwtVerify(token, this.key, { algorithms: ['HS256'], issuer: ISSUER });
      // A token made for one purpose can never be used for another.
      if (payload.purpose !== purpose) throw new Error('wrong purpose');
      return payload;
    } catch {
      throw AppError.unauthorized('Session expired. Please sign in again', 'INVALID_TOKEN');
    }
  }

  signSession(c: SessionClaims): Promise<string> {
    return this.sign('session', { sub: c.userId, org: c.orgId }, this.sessionTtlSeconds);
  }

  async verifySession(token: string): Promise<SessionClaims> {
    const p = await this.verify(token, 'session');
    if (typeof p.sub !== 'string' || typeof p.org !== 'string') throw AppError.unauthorized();
    return { userId: p.sub, orgId: p.org };
  }

  signTicket(purpose: TicketPurpose, claims: Record<string, string>): Promise<string> {
    return this.sign(purpose, claims, TICKET_TTL_SECONDS);
  }

  async verifyTicket(token: string, purpose: TicketPurpose): Promise<Record<string, string>> {
    const p = await this.verify(token, purpose);
    return Object.fromEntries(Object.entries(p).filter((e): e is [string, string] => typeof e[1] === 'string'));
  }
}
