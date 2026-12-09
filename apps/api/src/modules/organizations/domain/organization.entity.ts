export type OrganizationStatus = 'active' | 'suspended';
export type PlanKey = 'free' | 'individual' | 'enterprise';

/** An agency. This is the tenant itself, so it has no org_id of its own. */
export interface Organization {
  id: string;
  name: string;
  slug: string;
  planKey: PlanKey;
  status: OrganizationStatus;
}

export interface NewOrganization {
  name: string;
  slug: string;
}
