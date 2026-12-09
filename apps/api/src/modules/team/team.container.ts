import type { RequestHandler, Router } from 'express';
import type { IdentityPublicContract } from '@/modules/identity/identity.public';
import { ListTeamUseCase } from './application/usecases/listTeam.usecase';
import { buildTeamRouter } from './interface/team.route';
import type { TeamPublicContract } from './team.public';

export interface TeamDeps {
  identity: IdentityPublicContract;
  authenticate: RequestHandler;
}

export interface TeamContainer {
  contract: TeamPublicContract;
  buildRouter: () => Router;
}

export function buildTeamContainer({ identity, authenticate }: TeamDeps): TeamContainer {
  const listTeam = new ListTeamUseCase(identity);
  return {
    contract: { list: () => listTeam.execute() },
    buildRouter: () => buildTeamRouter(listTeam, authenticate),
  };
}
