import { Schema, model, type InferSchemaType } from 'mongoose';

/** Users are global: one person can belong to several agencies through memberships. */
const userSchema = new Schema(
  {
    phone_e164: { type: String, required: true, unique: true },
    name: { type: String, trim: true, maxlength: 80, default: null },
    status: { type: String, enum: ['active', 'disabled'], default: 'active' },
    last_login_at: { type: Date, default: null },
  },
  { timestamps: true },
);

export type UserDoc = InferSchemaType<typeof userSchema>;
export const UserModel = model('User', userSchema);
