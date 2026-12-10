import type { RoleKey } from '@toursaas/contracts';
import type { Membership, NewMembership } from './membership.entity';

/**
 * Memberships are agency records. The names say which calls cross agencies on purpose; the
 * others only ever see the agency of the current request.
 */
export interface MembershipRepositoryPort {
  create(membership: NewMembership): Promise<Membership>;
  /** The person's active membership in this one agency, or null. */
  findActive(userId: string, orgId: string): Promise<Membership | null>;
  /** Deliberately across agencies: where can this person sign in? Used before one is chosen. */
  findActiveAcrossAgencies(userId: string): Promise<Membership[]>;
  /** Everyone in the agency of the current request. */
  listInCurrentAgency(): Promise<Membership[]>;
  /** Deliberately across agencies: active members in each of these agencies. Agencies with none are absent. */
  countActiveByAgency(orgIds: string[]): Promise<Record<string, number>>;
  /** Deliberately in one named agency: switches a person off or on there. False if they are not a member. */
  setStatusInAgency(orgId: string, userId: string, status: 'active' | 'disabled'): Promise<boolean>;
  /** Deliberately in one named agency: gives a person a new role there. False if they are not a member. */
  setRoleInAgency(orgId: string, userId: string, role: RoleKey): Promise<boolean>;
  /** Deliberately in one named agency: everyone in it, whatever their status. */
  listInAgency(orgId: string): Promise<Membership[]>;
  /** Deliberately across agencies: the latest sign-in among each agency's active people. Agencies where nobody ever signed in are absent. */
  lastLoginByAgency(orgIds: string[]): Promise<Record<string, Date>>;
  /** Deliberately across agencies: every active membership. */
  countAllActive(): Promise<number>;
  /** Undoes a sign-up that failed midway. */
  deleteAllInAgency(orgId: string): Promise<void>;
}
