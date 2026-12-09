import { Schema, model } from 'mongoose';

/**
 * A person, identified by mobile number. One person can belong to several agencies through
 * memberships, so users are global rather than tenant-scoped.
 */
const userSchema = new Schema(
  {
    phone_e164: { type: String, required: true, unique: true },
    name: { type: String, trim: true, maxlength: 80, default: null },
    status: { type: String, enum: ['active', 'disabled'], default: 'active' },
    last_login_at: { type: Date, default: null },
  },
  { timestamps: true },
);

export const User = model('User', userSchema);
