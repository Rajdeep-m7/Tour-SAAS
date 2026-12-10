import { Schema, model, type InferSchemaType } from 'mongoose';
import { tenantPlugin } from '@/shared/tenant/plugin';

const str = { type: String, default: '' };

/** One document per agency. Field limits are enforced by the zod schema in contracts. */
const agencyProfileSchema = new Schema(
  {
    phone: str,
    email: str,
    address: str,
    website: str,
    brand_color: str,
    logo_url: str,
    tax_label: str,
    tax_id: str,
    bank_name: str,
    account_holder: str,
    account_number: str,
    ifsc: str,
    upi_id: str,
    terms: str,
    inclusions: str,
    exclusions: str,
    cancellation_policy: str,
  },
  { timestamps: true },
);
agencyProfileSchema.plugin(tenantPlugin);
// One profile per agency. Named, because the tenant plugin already makes a plain org_id index.
agencyProfileSchema.index({ org_id: 1 }, { unique: true, name: 'one_profile_per_agency' });

export type AgencyProfileDoc = InferSchemaType<typeof agencyProfileSchema>;
export const AgencyProfileModel = model('AgencyProfile', agencyProfileSchema);
