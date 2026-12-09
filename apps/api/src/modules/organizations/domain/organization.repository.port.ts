import type { NewOrganization, Organization } from './organization.entity';

export interface OrganizationRepositoryPort {
  create(org: NewOrganization): Promise<Organization>;
  findById(id: string): Promise<Organization | null>;
  /** Only agencies that are not suspended. Unknown ids are simply absent. */
  findActiveByIds(ids: string[]): Promise<Organization[]>;
  delete(id: string): Promise<void>;
}
