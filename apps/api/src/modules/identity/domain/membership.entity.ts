import type { RoleKey } from '@toursaas/contracts';

export type MembershipStatus = 'active' | 'invited' | 'disabled';

/** A person's place in one agency, with a role. */
export interface Membership {
  id: string;
  orgId: string;
  userId: string;
  role: RoleKey;
  status: MembershipStatus;
}

export interface NewMembership {
  orgId: string;
  userId: string;
  role: RoleKey;
}
