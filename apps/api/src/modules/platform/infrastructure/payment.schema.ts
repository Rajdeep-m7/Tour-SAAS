import { Schema, model, type InferSchemaType } from 'mongoose';
import { PAYMENT_METHODS, PLAN_KEYS } from '@toursaas/contracts';

/** Like the audit log, deliberately NOT tenant-scoped: it is the platform's own books. */
const schema = new Schema(
  {
    org_id: { type: Schema.Types.ObjectId, required: true, index: true },
    org_name: { type: String, required: true },
    amount_paise: { type: Number, required: true, min: 1 },
    paid_on: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/, index: true },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    reference: { type: String, default: null, maxlength: 80 },
    plan: { type: String, enum: PLAN_KEYS, required: true },
    extend_days: { type: Number, required: true, min: 1 },
    plan_ends_at: { type: Date, required: true },
    recorded_by: { type: String, required: true },
  },
  { timestamps: { createdAt: 'at', updatedAt: false } },
);

export type PaymentDoc = InferSchemaType<typeof schema>;
export const PaymentModel = model('PlatformPayment', schema);
