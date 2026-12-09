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
  /** Undoes a sign-up that failed midway. */
  deleteAllInAgency(orgId: string): Promise<void>;
}
