import type { AgencyProfileDto } from '@toursaas/contracts';

/** Everything on the profile except the agency name, which belongs to `organizations`. */
export type AgencyProfileFields = Omit<AgencyProfileDto, 'name'>;

/** A new agency starts with nothing filled in. The screen asks for details only when needed. */
export const EMPTY_PROFILE: AgencyProfileFields = {
  phone: '',
  email: '',
  address: '',
  website: '',
  brand_color: '',
  logo_url: '',
  tax_label: '',
  tax_id: '',
  bank_name: '',
  account_holder: '',
  account_number: '',
  ifsc: '',
  upi_id: '',
  terms: '',
  inclusions: '',
  exclusions: '',
  cancellation_policy: '',
};
