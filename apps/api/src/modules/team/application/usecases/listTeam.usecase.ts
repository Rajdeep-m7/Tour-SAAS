import type { TeamMemberDto } from '@toursaas/contracts';
import type { IdentityPublicContract } from '@/modules/identity/identity.public';

/** The people in the current agency. Reads identity through its public contract. */
export class ListTeamUseCase {
  constructor(private readonly identity: IdentityPublicContract) {}
  execute(): Promise<TeamMemberDto[]> {
    return this.identity.listMembers();
  }
}
