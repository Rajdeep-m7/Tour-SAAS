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
