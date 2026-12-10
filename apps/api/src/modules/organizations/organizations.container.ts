import type { Organization } from './domain/organization.entity';
import {
  CreateOrganizationUseCase,
  DeleteOrganizationUseCase,
  FindActiveOrganizationsUseCase,
  GetCodePrefixUseCase,
  GetOrganizationUseCase,
  RenameOrganizationUseCase,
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
  planEndsAt: o.planEndsAt,
  status: o.status,
  codePrefix: o.codePrefix,
  createdAt: o.createdAt,
  adminNote: o.adminNote,
  limitOverrides: o.limitOverrides,
});

export function buildOrganizationsContainer(): OrganizationsContainer {
  const repo = new MongoOrganizationRepository();
  const create = new CreateOrganizationUseCase(repo);
  const get = new GetOrganizationUseCase(repo);
  const findActive = new FindActiveOrganizationsUseCase(repo);
  const remove = new DeleteOrganizationUseCase(repo);
  const rename = new RenameOrganizationUseCase(repo);
  const codePrefix = new GetCodePrefixUseCase(repo);

  return {
    contract: {
      create: async (name) => summary(await create.execute(name)),
      getById: async (id) => {
        const org = await get.execute(id);
        return org ? summary(org) : null;
      },
      findActiveByIds: async (ids) => (await findActive.execute(ids)).map(summary),
      list: async (query, page, limit) => {
        const r = await repo.list(query, page, limit);
        return { items: r.items.map(summary), total: r.total };
      },
      counts: () => repo.counts(),
      countCreatedSince: (since) => repo.countCreatedSince(since),
      setAdminNote: (id, note) => repo.setAdminNote(id, note),
      setLimitOverrides: (id, o) => repo.setLimitOverrides(id, o),
      setPlan: (id, plan, endsAt) => repo.setPlan(id, plan, endsAt),
      setStatus: (id, status) => repo.setStatus(id, status),
      rename: (id, name) => rename.execute(id, name),
      getCodePrefix: (id) => codePrefix.execute(id),
      remove: (id) => remove.execute(id),
    },
  };
}
