import { describe, expect, it } from 'vitest';
import { loadEnv } from '@/config/env';

const good = { JWT_SECRET: 'x'.repeat(32) };

describe('environment validation', () => {
  it('accepts a minimal valid setup and applies defaults', () => {
    const e = loadEnv({ ...good, NODE_ENV: 'development' });
    expect(e.PORT).toBe(8100);
    expect(e.WEB_ORIGIN).toBe('http://localhost:3000');
    expect(e.OTP_SENDER).toBe('console');
  });

  it('refuses to start without a JWT secret', () => {
    expect(() => loadEnv({ NODE_ENV: 'development' })).toThrow(/JWT_SECRET/);
  });

  it('refuses a short JWT secret', () => {
    expect(() => loadEnv({ JWT_SECRET: 'too-short' })).toThrow(/at least 32/);
  });

  it('refuses the console OTP sender in production', () => {
    expect(() => loadEnv({ ...good, NODE_ENV: 'production', OTP_SENDER: 'console' })).toThrow(/not allowed in production/);
  });

  it('refuses a bad port, origin or log level', () => {
    expect(() => loadEnv({ ...good, PORT: 'abc' })).toThrow();
    expect(() => loadEnv({ ...good, PORT: '-5' })).toThrow();
    expect(() => loadEnv({ ...good, WEB_ORIGIN: 'not a url' })).toThrow();
    expect(() => loadEnv({ ...good, LOG_LEVEL: 'loud' })).toThrow();
  });

  it('keeps the platform admin off unless numbers are set, and allows a short password only outside production', () => {
    const dev = loadEnv({ ...good, PLATFORM_ADMIN_PHONES: '9832349168', PLATFORM_ADMIN_PASSWORD: 'admin123' });
    expect(dev.PLATFORM_ADMIN_PHONES).toBe('9832349168');
    expect(loadEnv(good)).toMatchObject({ PLATFORM_ADMIN_PHONES: '', PLATFORM_ADMIN_PASSWORD: '' });
    const live = { ...good, NODE_ENV: 'production' as const };
    expect(() => loadEnv({ ...live, PLATFORM_ADMIN_PHONES: '9832349168', PLATFORM_ADMIN_PASSWORD: 'admin123' })).toThrow(/PLATFORM_ADMIN_PASSWORD.*12/);
    expect(() => loadEnv({ ...live, PLATFORM_ADMIN_PHONES: '9832349168' })).toThrow(/PLATFORM_ADMIN_PASSWORD/);
  });

  it('error never echoes the platform admin password', () => {
    try {
      loadEnv({ ...good, NODE_ENV: 'production', PLATFORM_ADMIN_PHONES: '9832349168', PLATFORM_ADMIN_PASSWORD: 'admin123' });
      expect.unreachable();
    } catch (e) {
      expect(String(e)).not.toContain('admin123');
    }
  });

  it('reads the port as a number', () => {
    expect(loadEnv({ ...good, PORT: '9100' }).PORT).toBe(9100);
  });

  it('error message names the problem but never echoes the secret value', () => {
    const secret = 'short-secret-value';
    try {
      loadEnv({ JWT_SECRET: secret });
      expect.unreachable();
    } catch (e) {
      expect(String(e)).not.toContain(secret);
    }
  });
});
