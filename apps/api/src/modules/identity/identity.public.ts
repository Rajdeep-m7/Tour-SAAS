import type { TeamMemberDto } from '@toursaas/contracts';
import type { AuthContext } from '@/shared/http/authenticate.middleware';
import type { OwnerChange } from './application/usecases/changeOwner.usecase';

export type { OwnerChange, PersonRef } from './application/usecases/changeOwner.usecase';

/** The only thing another module may import from `identity/`. Keep it small. */
export interface IdentityPublicContract {
  /** Who is calling, from a session token. Throws if the session is not valid right now. */
  resolveSession(token: string): Promise<AuthContext>;
  /** The people in the agency of the current request (call inside an authenticated request). */
  listMembers(): Promise<TeamMemberDto[]>;
  /** Switches a person off or on in one agency (off takes effect on their next request). False if they are not a member. Used only by the platform admin. */
  setMemberStatus(orgId: string, userId: string, status: 'active' | 'disabled'): Promise<boolean>;
  /** Makes someone the owner of an agency and the old owners admins. Used only by the platform admin. */
  changeOwner(orgId: string, target: { userId: string } | { phone: string }): Promise<OwnerChange>;
  /** The latest sign-in among each agency's people. Agencies where nobody ever signed in are absent. Used only by the platform admin. */
  lastLogins(orgIds: string[]): Promise<Record<string, Date>>;
  /** When each of these people last signed in (people who never have are absent). Used only by the platform admin. */
  memberLastLogins(userIds: string[]): Promise<Record<string, Date>>;
  /** Active people across every agency. Used only by the platform admin. */
  totalMembers(): Promise<number>;
  /** Active members in each agency, across agencies. Used only by the platform admin. */
  countMembers(orgIds: string[]): Promise<Record<string, number>>;
}
