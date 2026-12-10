import { Schema, model, type InferSchemaType } from 'mongoose';

const organizationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, lowercase: true },
    code_prefix: { type: String, default: null },
    admin_note: { type: String, default: null, maxlength: 1000 },
    // Hand-set limits. null follows the plan, 0 means unlimited, any other number is the cap.
    limit_overrides: {
      itineraries_per_month: { type: Number, default: null, min: 0 },
      members: { type: Number, default: null, min: 0 },
    },
    plan_key: { type: String, enum: ['free', 'individual', 'enterprise'], default: 'free' },
    plan_ends_at: { type: Date, default: null },
    status: { type: String, enum: ['active', 'suspended'], default: 'active', index: true },
  },
  { timestamps: true },
);

export type OrganizationDoc = InferSchemaType<typeof organizationSchema>;
export const OrganizationModel = model('Organization', organizationSchema);
