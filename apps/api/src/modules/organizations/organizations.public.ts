import type { LimitOverrides } from '@toursaas/contracts';
import type { OrganizationStatus, PlanKey } from './domain/organization.entity';

export interface OrganizationSummary {
  id: string;
  name: string;
  plan: PlanKey;
  /** When paid days end. Null on Free. */
  planEndsAt: Date | null;
  status: OrganizationStatus;
  codePrefix: string | null;
  createdAt: Date;
  adminNote: string | null;
  /** Limits set by hand for this agency, on top of its plan. */
  limitOverrides: LimitOverrides;
}

export interface OrganizationQuery {
  q?: string;
  status?: OrganizationStatus;
  plan?: PlanKey;
  /** Only paid agencies that have an end date. */
  paid?: boolean;
  /** Paid days end after this moment, and at or before `endsBefore`. */
  endsAfter?: Date;
  endsBefore?: Date;
  sort?: 'newest' | 'name' | 'ends_soon';
}

export interface OrganizationCounts {
  total: number;
  byStatus: Record<OrganizationStatus, number>;
  byPlan: Record<PlanKey, number>;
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
  /** Every agency, newest first. Used only by the platform admin. */
  list(query: OrganizationQuery, page: number, limit: number): Promise<{ items: OrganizationSummary[]; total: number }>;
  /** Agency totals by status and plan. Used only by the platform admin. */
  counts(): Promise<OrganizationCounts>;
  countCreatedSince(since: Date): Promise<number>;
  /** Sets this agency's hand-made limits (`null` follows the plan). Used only by the platform admin. */
  setLimitOverrides(id: string, overrides: LimitOverrides): Promise<void>;
  /** A private note for the platform team; an empty note clears it. Used only by the platform admin. */
  setAdminNote(id: string, note: string | null): Promise<void>;
  /** Sets the plan and the day its paid days end (null for Free). Used only by the platform admin. */
  setPlan(id: string, plan: PlanKey, endsAt: Date | null): Promise<void>;
  /** Suspending stops everyone in the agency at their next request. Used only by the platform admin. */
  setStatus(id: string, status: OrganizationStatus): Promise<void>;
  /** Used only to undo a sign-up that failed midway. */
  remove(id: string): Promise<void>;
}
