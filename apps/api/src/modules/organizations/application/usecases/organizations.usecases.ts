import type { Organization } from '../../domain/organization.entity';
import type { OrganizationRepositoryPort } from '../../domain/organization.repository.port';
import { makeSlug } from '../services/slug';

export class CreateOrganizationUseCase {
  constructor(private readonly orgs: OrganizationRepositoryPort) {}
  execute(name: string): Promise<Organization> {
    return this.orgs.create({ name: name.trim(), slug: makeSlug(name) });
  }
}

export class GetOrganizationUseCase {
  constructor(private readonly orgs: OrganizationRepositoryPort) {}
  execute(id: string): Promise<Organization | null> {
    return this.orgs.findById(id);
  }
}

export class FindActiveOrganizationsUseCase {
  constructor(private readonly orgs: OrganizationRepositoryPort) {}
  execute(ids: string[]): Promise<Organization[]> {
    return ids.length ? this.orgs.findActiveByIds(ids) : Promise.resolve([]);
  }
}

export class DeleteOrganizationUseCase {
  constructor(private readonly orgs: OrganizationRepositoryPort) {}
  execute(id: string): Promise<void> {
    return this.orgs.delete(id);
  }
}
