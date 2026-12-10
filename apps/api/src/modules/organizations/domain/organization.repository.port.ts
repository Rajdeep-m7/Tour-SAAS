import type { NewOrganization, Organization } from './organization.entity';

export interface OrganizationRepositoryPort {
  create(org: NewOrganization): Promise<Organization>;
  findById(id: string): Promise<Organization | null>;
  /** Only agencies that are not suspended. Unknown ids are simply absent. */
  findActiveByIds(ids: string[]): Promise<Organization[]>;
  rename(id: string, name: string): Promise<void>;
  /** Sets the prefix only if the agency has none yet, so a number prefix never changes once used. */
  setCodePrefixIfMissing(id: string, prefix: string): Promise<void>;
  delete(id: string): Promise<void>;
}
