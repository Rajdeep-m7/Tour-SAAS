import type { AgencyProfileFields } from './agencyProfile.entity';

/** The profile of the agency in the current request. Tenant scoping is the adapter's job. */
export interface AgencyProfileRepositoryPort {
  /** Null when the agency has not saved a profile yet. */
  get(): Promise<AgencyProfileFields | null>;
  /** Creates the profile on first save, otherwise changes only the given fields. */
  save(patch: Partial<AgencyProfileFields>): Promise<AgencyProfileFields>;
}
