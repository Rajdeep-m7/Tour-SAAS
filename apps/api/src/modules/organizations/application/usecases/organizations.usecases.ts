import { AppError } from '@/shared/errors/AppError';
import type { Organization } from '../../domain/organization.entity';
import type { OrganizationRepositoryPort } from '../../domain/organization.repository.port';
import { makeCodePrefix } from '../services/codePrefix';
import { makeSlug } from '../services/slug';

export class CreateOrganizationUseCase {
  constructor(private readonly orgs: OrganizationRepositoryPort) {}
  execute(name: string): Promise<Organization> {
    return this.orgs.create({ name: name.trim(), slug: makeSlug(name), codePrefix: makeCodePrefix(name) });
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

export class RenameOrganizationUseCase {
  constructor(private readonly orgs: OrganizationRepositoryPort) {}
  execute(id: string, name: string): Promise<void> {
    return this.orgs.rename(id, name.trim());
  }
}

export class DeleteOrganizationUseCase {
  constructor(private readonly orgs: OrganizationRepositoryPort) {}
  execute(id: string): Promise<void> {
    return this.orgs.delete(id);
  }
}

/** The letters for this agency's numbers. Agencies made before prefixes existed get theirs from their name the first time. */
export class GetCodePrefixUseCase {
  constructor(private readonly orgs: OrganizationRepositoryPort) {}
  async execute(id: string): Promise<string> {
    const org = await this.orgs.findById(id);
    if (!org) throw AppError.notFound('Agency not found');
    if (org.codePrefix) return org.codePrefix;
    const prefix = makeCodePrefix(org.name);
    await this.orgs.setCodePrefixIfMissing(id, prefix);
    // If two requests raced, the stored one wins.
    return (await this.orgs.findById(id))?.codePrefix ?? prefix;
  }
}
