import type { OrganizationStatus, PlanKey } from './domain/organization.entity';

export interface OrganizationSummary {
  id: string;
  name: string;
  plan: PlanKey;
  status: OrganizationStatus;
}

/** The only thing another module may import from `organizations/`. Keep it small. */
export interface OrganizationsPublicContract {
  /** Creates an agency on the Free plan. */
  create(name: string): Promise<OrganizationSummary>;
  getById(id: string): Promise<OrganizationSummary | null>;
  /** Agencies among `ids` that are not suspended. */
  findActiveByIds(ids: string[]): Promise<OrganizationSummary[]>;
  /** Used only to undo a sign-up that failed midway. */
  remove(id: string): Promise<void>;
}
