import { describe, expect, it } from 'vitest';
import type { AppError } from '@/shared/errors/AppError';
import type { PlatformTokenPort } from '../../domain/audit';
import { LOGIN_LOCK_MS, MAX_LOGIN_FAILURES, PlatformLoginUseCases } from './platform.usecases';

const ADMIN = '+919832349168';
const tokens: PlatformTokenPort = { ttlSeconds: 60, sign: async (p) => `token-for-${p}`, verify: async (t) => t.replace('token-for-', '') };

const setup = (password = 'pw-123456') => {
  let t = 1_000_000;
  const login = new PlatformLoginUseCases(new Set([ADMIN]), password, tokens, () => t);
  return { login, advance: (ms: number) => (t += ms) };
};
const code = async (p: Promise<unknown>) => ((await p.then(() => null, (e: unknown) => e)) as AppError | null)?.code;

describe('platform admin login', () => {
  it('returns a token for the right number and password', async () => {
    expect(await setup().login.login(ADMIN, 'pw-123456')).toBe(`token-for-${ADMIN}`);
  });

  it('refuses everything else the same way', async () => {
    const { login } = setup();
    expect(await code(login.login(ADMIN, 'nope'))).toBe('INVALID_CREDENTIALS');
    expect(await code(login.login('+919000000000', 'pw-123456'))).toBe('INVALID_CREDENTIALS');
  });

  it('lets nobody in without a configured password, even an empty guess', async () => {
    const { login } = setup('');
    expect(await code(login.login(ADMIN, ''))).toBe('INVALID_CREDENTIALS');
    expect(await code(login.login(ADMIN, 'anything'))).toBe('INVALID_CREDENTIALS');
  });

  it('cannot be unlocked by flooding it with failed logins for other numbers', async () => {
    const { login } = setup();
    for (let i = 0; i < MAX_LOGIN_FAILURES; i++) await code(login.login(ADMIN, 'bad'));
    for (let i = 0; i < 3000; i++) await code(login.login(`+91900${String(i).padStart(7, '0')}`, 'bad'));
    expect(await code(login.login(ADMIN, 'pw-123456'))).toBe('LOGIN_LOCKED');
  });

  it('does not let a flood show which numbers are admins', async () => {
    const { login } = setup();
    const stranger = '+919000000001';
    for (let i = 0; i < MAX_LOGIN_FAILURES; i++) {
      await code(login.login(ADMIN, 'bad'));
      await code(login.login(stranger, 'bad'));
    }
    for (let i = 0; i < 3000; i++) await code(login.login(`+91901${String(i).padStart(7, '0')}`, 'bad'));
    // Both are still locked, so a lock that outlives a flood says nothing about who is an admin.
    expect(await code(login.login(ADMIN, 'pw-123456'))).toBe('LOGIN_LOCKED');
    expect(await code(login.login(stranger, 'pw-123456'))).toBe('LOGIN_LOCKED');
  });

  it('locks after the allowed wrong tries and unlocks once the time has passed', async () => {
    const { login, advance } = setup();
    for (let i = 0; i < MAX_LOGIN_FAILURES; i++) expect(await code(login.login(ADMIN, 'bad'))).toBe('INVALID_CREDENTIALS');
    expect(await code(login.login(ADMIN, 'pw-123456'))).toBe('LOGIN_LOCKED');
    advance(LOGIN_LOCK_MS - 1000);
    expect(await code(login.login(ADMIN, 'pw-123456'))).toBe('LOGIN_LOCKED');
    advance(2000);
    expect(await login.login(ADMIN, 'pw-123456')).toBe(`token-for-${ADMIN}`);
  });

  it('a right password before the limit clears the count', async () => {
    const { login } = setup();
    for (let i = 0; i < MAX_LOGIN_FAILURES - 1; i++) await code(login.login(ADMIN, 'bad'));
    await login.login(ADMIN, 'pw-123456');
    for (let i = 0; i < MAX_LOGIN_FAILURES - 1; i++) expect(await code(login.login(ADMIN, 'bad'))).toBe('INVALID_CREDENTIALS');
  });

  it('does not grow without limit when someone tries many numbers', async () => {
    const { login } = setup();
    for (let i = 0; i < 1500; i++) await code(login.login(`+9190000${String(i).padStart(5, '0')}`, 'bad'));
    // Still answers normally afterwards.
    expect(await login.login(ADMIN, 'pw-123456')).toBe(`token-for-${ADMIN}`);
  });
});
