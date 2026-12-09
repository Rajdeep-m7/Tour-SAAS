import { Schema, model } from 'mongoose';

/** One pending login code per mobile number. The code itself is never stored, only its hash. */
const otpSchema = new Schema({
  phone_e164: { type: String, required: true, unique: true },
  code_hash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  created_at: { type: Date, required: true },
  // MongoDB deletes the document once this time passes.
  expires_at: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
});

export const Otp = model('Otp', otpSchema);
