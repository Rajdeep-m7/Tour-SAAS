import { Schema, model, type InferSchemaType } from 'mongoose';

/**
 * An agency. This is the tenant itself, so it has no org_id of its own.
 * Plan and limits grow into their own collection later; for now only the plan key is kept.
 */
const organizationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, lowercase: true },
    plan_key: { type: String, enum: ['free', 'individual', 'enterprise'], default: 'free' },
    status: { type: String, enum: ['active', 'suspended'], default: 'active', index: true },
  },
  { timestamps: true },
);

export type OrganizationDoc = InferSchemaType<typeof organizationSchema>;
export const Organization = model('Organization', organizationSchema);
