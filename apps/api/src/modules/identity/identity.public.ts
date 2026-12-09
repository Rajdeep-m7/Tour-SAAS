import type { TeamMemberDto } from '@toursaas/contracts';
import type { AuthContext } from '@/shared/http/authenticate.middleware';

/** The only thing another module may import from `identity/`. Keep it small. */
export interface IdentityPublicContract {
  /** Who is calling, from a session token. Throws if the session is not valid right now. */
  resolveSession(token: string): Promise<AuthContext>;
  /** The people in the agency of the current request (call inside an authenticated request). */
  listMembers(): Promise<TeamMemberDto[]>;
}
