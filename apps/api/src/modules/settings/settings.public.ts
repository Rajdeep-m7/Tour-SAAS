import type { AgencyProfileDto } from '@toursaas/contracts';

/** The only thing another module may import from `settings/`. */
export interface SettingsPublicContract {
  /** An agency's profile (name, branding, tax and bank details, default terms) by agency id. */
  getAgencyProfile(orgId: string): Promise<AgencyProfileDto>;
}
