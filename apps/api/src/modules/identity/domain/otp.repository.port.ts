import type { OtpRecord } from './otp.entity';

export interface OtpRepositoryPort {
  findByPhone(phone: string): Promise<OtpRecord | null>;
  /** Replaces any pending code for this number. */
  save(code: { phone: string; codeHash: string; createdAt: Date; expiresAt: Date }): Promise<void>;
  /**
   * Counts one try, atomically, and returns the record, but only if it is unexpired and has
   * fewer than `maxAttempts` tries. Counting before comparing means parallel guesses cannot
   * beat the limit.
   */
  registerAttempt(phone: string, now: Date, maxAttempts: number): Promise<OtpRecord | null>;
  /** Deletes the code if it is still this one. True only for the caller that deleted it. */
  consume(id: string, codeHash: string): Promise<boolean>;
}
