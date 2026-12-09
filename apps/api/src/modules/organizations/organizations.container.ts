import type { Organization } from './domain/organization.entity';
import {
  CreateOrganizationUseCase,
  DeleteOrganizationUseCase,
  FindActiveOrganizationsUseCase,
  GetOrganizationUseCase,
} from './application/usecases/organizations.usecases';
import { MongoOrganizationRepository } from './infrastructure/mongoOrganization.adapter';
import type { OrganizationsPublicContract, OrganizationSummary } from './organizations.public';

export interface OrganizationsContainer {
  contract: OrganizationsPublicContract;
}

const summary = (o: Organization): OrganizationSummary => ({
  id: o.id,
  name: o.name,
  plan: o.planKey,
  status: o.status,
});

export function buildOrganizationsContainer(): OrganizationsContainer {
  const repo = new MongoOrganizationRepository();
  const create = new CreateOrganizationUseCase(repo);
  const get = new GetOrganizationUseCase(repo);
  const findActive = new FindActiveOrganizationsUseCase(repo);
  const remove = new DeleteOrganizationUseCase(repo);

  return {
    contract: {
      create: async (name) => summary(await create.execute(name)),
      getById: async (id) => {
        const org = await get.execute(id);
        return org ? summary(org) : null;
      },
      findActiveByIds: async (ids) => (await findActive.execute(ids)).map(summary),
      remove: (id) => remove.execute(id),
    },
  };
}
