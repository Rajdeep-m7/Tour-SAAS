import type { OrganizationStatus, PlanKey } from './domain/organization.entity';

export interface OrganizationSummary {
  id: string;
  name: string;
  plan: PlanKey;
  /** When paid days end. Null on Free. */
  planEndsAt: Date | null;
  status: OrganizationStatus;
}

/** The only thing another module may import from `organizations/`. Keep it small. */
export interface OrganizationsPublicContract {
  /** Creates an agency on the Free plan. */
  create(name: string): Promise<OrganizationSummary>;
  getById(id: string): Promise<OrganizationSummary | null>;
  /** Agencies among `ids` that are not suspended. */
  findActiveByIds(ids: string[]): Promise<OrganizationSummary[]>;
  rename(id: string, name: string): Promise<void>;
  /** The letters at the front of this agency's numbers, such as "HE" for Himalayan Escapes. */
  getCodePrefix(id: string): Promise<string>;
  /** Used only to undo a sign-up that failed midway. */
  remove(id: string): Promise<void>;
}
