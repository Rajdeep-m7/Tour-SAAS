import { randomInt } from 'node:crypto';
import { AppError } from '@/shared/errors/AppError';
import type { CodeHasherPort } from '../../domain/codeHasher.port';
import type { OtpRepositoryPort } from '../../domain/otp.repository.port';
import type { OtpSenderPort } from '../../domain/otpSender.port';

export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;

const sixDigits = (): string => String(randomInt(100000, 1000000));

/**
 * Sends a new login code. The caller gets the same answer whether or not the number already
 * has an account, so this cannot be used to find out who is a customer.
 */
export class RequestOtpUseCase {
  constructor(
    private readonly otps: OtpRepositoryPort,
    private readonly hasher: CodeHasherPort,
    private readonly sender: OtpSenderPort,
    private readonly now: () => Date = () => new Date(),
    private readonly generateCode: () => string = sixDigits,
  ) {}

  async execute(phone: string): Promise<void> {
    const now = this.now();
    const existing = await this.otps.findByPhone(phone);
    if (existing && now.getTime() - existing.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
      throw AppError.tooManyRequests('Please wait a minute before asking for another code', 'OTP_COOLDOWN');
    }
    const code = this.generateCode();
    await this.otps.save({
      phone,
      codeHash: this.hasher.hash(phone, code),
      createdAt: now,
      expiresAt: new Date(now.getTime() + OTP_TTL_MS),
    });
    await this.sender.sendCode(phone, code);
  }
}
