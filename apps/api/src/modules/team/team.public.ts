import type { TeamMemberDto } from '@toursaas/contracts';

/** The only thing another module may import from `team/`. */
export interface TeamPublicContract {
  list(): Promise<TeamMemberDto[]>;
}
