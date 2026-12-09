import { logger } from '@/shared/logger';

/** Delivers a login code. The WhatsApp (WAAgent / Meta) sender implements this later. */
export interface OtpSender {
  sendCode(phoneE164: string, code: string): Promise<void>;
}

/** Development only: prints the code to the server log. Refused in production by env.ts. */
export class ConsoleOtpSender implements OtpSender {
  async sendCode(phoneE164: string, code: string): Promise<void> {
    logger.warn({ phone: phoneE164, code }, 'DEV login code (console sender)');
  }
}

/**
 * Development only: prints the code in the API console, then hands it to the real sender.
 * The code is printed first, so you can still log in if the real delivery is slow or fails.
 * Never use in production: codes must not reach logs. `createOtpSender` enforces this.
 */
export class DevConsoleOtpSender implements OtpSender {
  constructor(private readonly inner: OtpSender) {}
  async sendCode(phoneE164: string, code: string): Promise<void> {
    logger.warn({ phone: phoneE164, code }, 'DEV login code (also sent to the real sender)');
    await this.inner.sendCode(phoneE164, code);
  }
}

/**
 * Picks the sender for this environment. Today only the console sender exists; when the
 * WhatsApp sender is added it becomes `real`, and in development it is wrapped so the code is
 * also printed in the console.
 */
export const createOtpSender = (nodeEnv: 'development' | 'production' | 'test', real?: OtpSender): OtpSender => {
  if (real) return nodeEnv === 'development' ? new DevConsoleOtpSender(real) : real;
  // No real sender: only development and tests may fall back to printing codes. Fail closed
  // elsewhere, so a missing sender can never silently start logging codes in production.
  if (nodeEnv === 'production') throw new Error('No real OTP sender is configured; refusing to start in production');
  return new ConsoleOtpSender();
};

/** Test helper: remembers the last code sent to each number. */
export class MemoryOtpSender implements OtpSender {
  readonly sent = new Map<string, string>();
  async sendCode(phoneE164: string, code: string): Promise<void> {
    this.sent.set(phoneE164, code);
  }
}

let sender: OtpSender = new ConsoleOtpSender();
export const getOtpSender = (): OtpSender => sender;
export const setOtpSender = (next: OtpSender): void => {
  sender = next;
};
