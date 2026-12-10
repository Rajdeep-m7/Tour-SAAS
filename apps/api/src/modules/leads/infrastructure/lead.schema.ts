import { Schema, model, type InferSchemaType } from 'mongoose';
import { LEAD_SOURCES, LEAD_STATUSES } from '@toursaas/contracts';
import { tenantPlugin } from '@/shared/tenant/plugin';

const noteSchema = new Schema(
  {
    kind: { type: String, enum: ['note', 'status', 'system'], required: true },
    text: { type: String, required: true, maxlength: 2000 },
    by_name: { type: String, required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: true },
);

const leadSchema = new Schema(
  {
    code: { type: String, required: true },
    customer_id: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    destination: { type: String, required: true, trim: true, maxlength: 100 },
    travel_date: { type: String, default: null },
    nights: { type: Number, default: null },
    adults: { type: Number, default: 2 },
    children: { type: Number, default: 0 },
    budget_paise: { type: Number, default: null },
    source: { type: String, enum: LEAD_SOURCES, default: 'manual' },
    status: { type: String, enum: LEAD_STATUSES, default: 'new' },
    lost_reason: { type: String, default: '' },
    assigned_to: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    next_follow_up_at: { type: Date, default: null },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    notes: { type: [noteSchema], default: [] },
  },
  { timestamps: true },
);
leadSchema.plugin(tenantPlugin);
leadSchema.index({ org_id: 1, code: 1 }, { unique: true });
leadSchema.index({ org_id: 1, status: 1, createdAt: -1 });
leadSchema.index({ org_id: 1, assigned_to: 1 });
leadSchema.index({ org_id: 1, customer_id: 1 });
leadSchema.index({ org_id: 1, next_follow_up_at: 1 });

export type LeadDoc = InferSchemaType<typeof leadSchema>;
export const LeadModel = model('Lead', leadSchema);
