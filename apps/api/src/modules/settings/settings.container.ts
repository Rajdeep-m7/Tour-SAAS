import type { RequestHandler, Router } from 'express';
import type { IdentityPublicContract } from '@/modules/identity/identity.public';
import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import { withTenant } from '@/shared/tenant/context';
import { GetAgencyProfileUseCase, UpdateAgencyProfileUseCase } from './application/usecases/agencyProfile.usecases';
import { GetPlanInfoUseCase } from './application/usecases/getPlanInfo.usecase';
import { MongoAgencyProfileRepository } from './infrastructure/mongoAgencyProfile.adapter';
import { buildSettingsRouter } from './interface/settings.route';
import type { SettingsPublicContract } from './settings.public';

export interface SettingsDeps {
  organizations: OrganizationsPublicContract;
  identity: IdentityPublicContract;
  authenticate: RequestHandler;
}

export interface SettingsContainer {
  contract: SettingsPublicContract;
  buildRouter: () => Router;
}

export function buildSettingsContainer({ organizations, identity, authenticate }: SettingsDeps): SettingsContainer {
  const profiles = new MongoAgencyProfileRepository();
  const getProfile = new GetAgencyProfileUseCase(organizations, profiles);
  const updateProfile = new UpdateAgencyProfileUseCase(organizations, profiles, getProfile);
  const getPlan = new GetPlanInfoUseCase(organizations, identity);

  return {
    // Callable from code that has no signed-in request (a public share page), so it sets the agency itself.
    contract: { getAgencyProfile: (orgId) => withTenant(orgId, () => getProfile.execute(orgId)) },
    buildRouter: () => buildSettingsRouter({ getProfile, updateProfile, getPlan }, authenticate),
  };
}
