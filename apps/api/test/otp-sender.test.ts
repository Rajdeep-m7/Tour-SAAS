import { describe, expect, it, vi } from 'vitest';
import { logger } from '@/shared/logging/logger';
import { MemoryOtpSender } from '@/modules/identity/application/testing/fakes';
import {
  ConsoleOtpSender,
  DevConsoleOtpSender,
  createOtpSender,
} from '@/modules/identity/infrastructure/otpSenders.adapter';

describe('createOtpSender', () => {
  it('in development, prints the code AND sends it through the real sender', async () => {
    const real = new MemoryOtpSender();
    const warn = vi.spyOn(logger, 'warn');
    const sender = createOtpSender('development', real);
    expect(sender).toBeInstanceOf(DevConsoleOtpSender);

    await sender.sendCode('+919876543210', '123456');

    expect(real.sent.get('+919876543210')).toBe('123456');
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ phone: '+919876543210', code: '123456' }),
      expect.any(String),
    );
    warn.mockRestore();
  });

  it('in development, still prints the code if the real sender fails', async () => {
    const failing = { sendCode: vi.fn().mockRejectedValue(new Error('provider down')) };
    const warn = vi.spyOn(logger, 'warn');
    await expect(createOtpSender('development', failing).sendCode('+919876543210', '654321')).rejects.toThrow(
      'provider down',
    );
    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ code: '654321' }), expect.any(String));
    warn.mockRestore();
  });

  it('in production, never prints the code', async () => {
    const real = new MemoryOtpSender();
    const warn = vi.spyOn(logger, 'warn');
    const info = vi.spyOn(logger, 'info');
    const sender = createOtpSender('production', real);
    expect(sender).toBe(real);

    await sender.sendCode('+919876543210', '123456');

    expect(JSON.stringify([warn.mock.calls, info.mock.calls])).not.toContain('123456');
    warn.mockRestore();
    info.mockRestore();
  });

  it('with no real sender, falls back to the console sender in development and test only', () => {
    expect(createOtpSender('development')).toBeInstanceOf(ConsoleOtpSender);
    expect(createOtpSender('test')).toBeInstanceOf(ConsoleOtpSender);
  });

  it('with no real sender in production, refuses instead of logging codes', () => {
    expect(() => createOtpSender('production')).toThrow(/refusing to start in production/);
  });
});
