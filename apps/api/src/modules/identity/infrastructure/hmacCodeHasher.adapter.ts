import { createHmac, timingSafeEqual } from 'node:crypto';
import type { CodeHasherPort } from '../domain/codeHasher.port';

/** Keyed hash, so a leaked database cannot be used to read or brute-force codes offline. */
export class HmacCodeHasher implements CodeHasherPort {
  constructor(private readonly secret: string) {}

  hash(phone: string, code: string): string {
    return createHmac('sha256', this.secret).update(`${phone}:${code}`).digest('hex');
  }

  matches(phone: string, code: string, storedHash: string): boolean {
    const a = Buffer.from(this.hash(phone, code), 'hex');
    const b = Buffer.from(storedHash, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
