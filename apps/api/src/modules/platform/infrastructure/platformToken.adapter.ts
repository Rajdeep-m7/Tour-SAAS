import { SignJWT, jwtVerify } from 'jose';
import { AppError } from '@/shared/errors/AppError';
import type { PlatformTokenPort } from '../domain/audit';

const ISSUER = 'toursaas';
/** Not the agency purpose "session", so neither kind of token can be used in the other's place. */
const PURPOSE = 'platform_session';

export class JosePlatformToken implements PlatformTokenPort {
  // Shorter than an agency session: this one can suspend agencies.
  readonly ttlSeconds = 8 * 60 * 60;
  private readonly key: Uint8Array;

  constructor(secret: string) {
    this.key = new TextEncoder().encode(secret);
  }

  sign(phone: string): Promise<string> {
    return new SignJWT({ purpose: PURPOSE })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(ISSUER)
      .setSubject(phone)
      .setIssuedAt()
      .setExpirationTime(`${this.ttlSeconds}s`)
      .sign(this.key);
  }

  async verify(token: string): Promise<string> {
    try {
      const { payload } = await jwtVerify(token, this.key, { algorithms: ['HS256'], issuer: ISSUER });
      if (payload.purpose !== PURPOSE || typeof payload.sub !== 'string') throw new Error('not a platform token');
      return payload.sub;
    } catch {
      throw AppError.unauthorized('Session expired. Please sign in again', 'INVALID_TOKEN');
    }
  }
}
