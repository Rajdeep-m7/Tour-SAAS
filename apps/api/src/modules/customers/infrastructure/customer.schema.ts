import { Schema, model, type InferSchemaType } from 'mongoose';
import { tenantPlugin } from '@/shared/tenant/plugin';

const customerSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    phone_e164: { type: String, required: true },
    email: { type: String, default: '' },
    city: { type: String, default: '' },
    notes: { type: String, default: '' },
  },
  { timestamps: true },
);
customerSchema.plugin(tenantPlugin);
// The same number is the same customer, inside one agency.
customerSchema.index({ org_id: 1, phone_e164: 1 }, { unique: true });
customerSchema.index({ org_id: 1, createdAt: -1 });

export type CustomerDoc = InferSchemaType<typeof customerSchema>;
export const CustomerModel = model('Customer', customerSchema);
