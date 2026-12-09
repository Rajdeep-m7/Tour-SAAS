import { logger } from '@/shared/logging/logger';
import type { OtpSenderPort } from '../domain/otpSender.port';

/** Development only: prints the code in the API console. */
export class ConsoleOtpSender implements OtpSenderPort {
  async sendCode(phoneE164: string, code: string): Promise<void> {
    logger.warn({ phone: phoneE164, code }, 'DEV login code (console sender)');
  }
}

/**
 * Development only: prints the code in the API console, then hands it to the real sender.
 * The code is printed first, so you can still log in if the real delivery is slow or fails.
 * Never used in production: codes must not reach logs. `createOtpSender` enforces this.
 */
export class DevConsoleOtpSender implements OtpSenderPort {
  constructor(private readonly inner: OtpSenderPort) {}
  async sendCode(phoneE164: string, code: string): Promise<void> {
    logger.warn({ phone: phoneE164, code }, 'DEV login code (also sent to the real sender)');
    await this.inner.sendCode(phoneE164, code);
  }
}

/**
 * Picks the sender for this environment. In development the real sender is wrapped so the code
 * is also printed. With no real sender, only development and tests may fall back to the
 * console; production refuses, so a missing sender can never silently start logging codes.
 */
export const createOtpSender = (
  nodeEnv: 'development' | 'production' | 'test',
  real?: OtpSenderPort,
): OtpSenderPort => {
  if (real) return nodeEnv === 'development' ? new DevConsoleOtpSender(real) : real;
  if (nodeEnv === 'production') throw new Error('No real OTP sender is configured; refusing to start in production');
  return new ConsoleOtpSender();
};
