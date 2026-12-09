import { Schema, model, type InferSchemaType } from 'mongoose';

/** One pending login code per mobile number. Only a hash of the code is stored. */
const otpSchema = new Schema({
  phone_e164: { type: String, required: true, unique: true },
  code_hash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  created_at: { type: Date, required: true },
  // MongoDB deletes the document once this time passes.
  expires_at: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
});

export type OtpDoc = InferSchemaType<typeof otpSchema>;
export const OtpModel = model('Otp', otpSchema);
