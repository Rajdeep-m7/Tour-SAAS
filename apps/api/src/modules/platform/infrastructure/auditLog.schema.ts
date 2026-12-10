import { Schema, model, type InferSchemaType } from 'mongoose';
import { AUDIT_ACTIONS } from '@toursaas/contracts';

/**
 * Deliberately NOT tenant-scoped: it belongs to the platform, not to any agency, and it must
 * outlive the agencies it talks about.
 */
const schema = new Schema(
  {
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    by: { type: String, required: true },
    org_id: { type: Schema.Types.ObjectId, required: true, index: true },
    org_name: { type: String, required: true },
    summary: { type: String, required: true },
    note: { type: String, default: null },
  },
  { timestamps: { createdAt: 'at', updatedAt: false } },
);
schema.index({ at: -1 });

export type AuditLogDoc = InferSchemaType<typeof schema>;
export const AuditLogModel = model('PlatformAuditLog', schema);
