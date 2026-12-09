import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { env } from '@/config/env';
import { tooMany } from '@/shared/errors';
import { Otp } from './otp.model';
import { getOtpSender } from './otp-sender';

const CODE_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
export const MAX_ATTEMPTS = 5;

/** Keyed hash, so a leaked database cannot be used to read or brute-force codes offline. */
const hashCode = (phone: string, code: string): string =>
  createHmac('sha256', env.JWT_SECRET).update(`${phone}:${code}`).digest('hex');

/**
 * Sends a new code. The reply is the same whether or not the number already has an account, so
 * this cannot be used to find out who is a customer.
 */
export const requestOtp = async (phone: string): Promise<void> => {
  const now = new Date();
  const existing = await Otp.findOne({ phone_e164: phone }).lean();
  if (existing && now.getTime() - existing.created_at.getTime() < RESEND_COOLDOWN_MS) {
    throw tooMany('Please wait a minute before asking for another code', 'OTP_COOLDOWN');
  }
  const code = String(randomInt(100000, 1000000));
  await Otp.findOneAndUpdate(
    { phone_e164: phone },
    {
      code_hash: hashCode(phone, code),
      attempts: 0,
      created_at: now,
      expires_at: new Date(now.getTime() + CODE_TTL_MS),
    },
    { upsert: true },
  );
  await getOtpSender().sendCode(phone, code);
};

/**
 * Checks a code. Each try is counted atomically before it is compared, so parallel guesses
 * cannot beat the attempt limit, and a correct code is consumed so it works only once.
 */
export const verifyOtp = async (phone: string, code: string): Promise<boolean> => {
  const record = await Otp.findOneAndUpdate(
    { phone_e164: phone, expires_at: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } },
    { new: true },
  );
  if (!record) return false;

  const a = Buffer.from(hashCode(phone, code), 'hex');
  const b = Buffer.from(record.code_hash, 'hex');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

  // Delete by hash too: if two requests race with the right code, only one deletes it.
  const consumed = await Otp.deleteOne({ _id: record._id, code_hash: record.code_hash });
  return consumed.deletedCount === 1;
};
