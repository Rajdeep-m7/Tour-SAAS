import type { LimitOverrides } from '@toursaas/contracts';
import type { NewOrganization, Organization, OrganizationStatus, PlanKey } from './organization.entity';

export type OrganizationSort = 'newest' | 'name' | 'ends_soon';

export interface OrganizationFilter {
  /** Part of the agency name, any case. */
  q?: string;
  status?: OrganizationStatus;
  plan?: PlanKey;
  /** Only agencies on a paid plan that has an end date. */
  paid?: boolean;
  /** Paid days end after this moment... */
  endsAfter?: Date;
  /** ...and at or before this one. */
  endsBefore?: Date;
  sort?: OrganizationSort;
}

export interface OrganizationCounts {
  total: number;
  byStatus: Record<OrganizationStatus, number>;
  byPlan: Record<PlanKey, number>;
}

export interface OrganizationRepositoryPort {
  /** Every agency. For the platform admin only. */
  list(filter: OrganizationFilter, page: number, limit: number): Promise<{ items: Organization[]; total: number }>;
  counts(): Promise<OrganizationCounts>;
  countCreatedSince(since: Date): Promise<number>;
  setLimitOverrides(id: string, overrides: LimitOverrides): Promise<void>;
  /** An empty note clears it. */
  setAdminNote(id: string, note: string | null): Promise<void>;
  setPlan(id: string, plan: PlanKey, endsAt: Date | null): Promise<void>;
  setStatus(id: string, status: OrganizationStatus): Promise<void>;
  create(org: NewOrganization): Promise<Organization>;
  findById(id: string): Promise<Organization | null>;
  /** Only agencies that are not suspended. Unknown ids are simply absent. */
  findActiveByIds(ids: string[]): Promise<Organization[]>;
  rename(id: string, name: string): Promise<void>;
  /** Sets the prefix only if the agency has none yet, so a number prefix never changes once used. */
  setCodePrefixIfMissing(id: string, prefix: string): Promise<void>;
  delete(id: string): Promise<void>;
}
