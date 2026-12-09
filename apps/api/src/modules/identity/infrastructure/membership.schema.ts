import { Schema, model, type InferSchemaType } from 'mongoose';
import { ROLE_KEYS } from '@toursaas/contracts';
import { tenantPlugin } from '@/shared/tenant/plugin';

/** A person's place in one agency. Tenant-scoped like every agency record. */
const membershipSchema = new Schema(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role_key: { type: String, enum: ROLE_KEYS, required: true },
    status: { type: String, enum: ['active', 'invited', 'disabled'], default: 'active' },
  },
  { timestamps: true },
);
membershipSchema.plugin(tenantPlugin);
membershipSchema.index({ org_id: 1, user_id: 1 }, { unique: true });

export type MembershipDoc = InferSchemaType<typeof membershipSchema>;
export const MembershipModel = model('Membership', membershipSchema);
