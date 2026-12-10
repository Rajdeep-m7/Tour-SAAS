import type { LimitOverrides } from '@toursaas/contracts';

export type OrganizationStatus = 'active' | 'suspended';
export type PlanKey = 'free' | 'individual' | 'enterprise';

/** An agency. This is the tenant itself, so it has no org_id of its own. */
export interface Organization {
  id: string;
  name: string;
  slug: string;
  planKey: PlanKey;
  /** When paid days end. Null on Free. Set by the platform admin. */
  planEndsAt: Date | null;
  status: OrganizationStatus;
  /** Letters at the front of this agency's numbers (HE-IT-00001). Null on agencies made before it existed. */
  codePrefix: string | null;
  createdAt: Date;
  /** A private note by the platform team. The agency never sees it. */
  adminNote: string | null;
  /** Limits set by hand for this agency, on top of its plan. */
  limitOverrides: LimitOverrides;
}

export interface NewOrganization {
  name: string;
  slug: string;
  codePrefix: string;
}
