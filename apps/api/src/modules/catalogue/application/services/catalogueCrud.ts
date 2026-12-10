import { AppError } from '@/shared/errors/AppError';
import { isDuplicateKey } from '@/shared/db/mongoErrors';
import type { CatalogueFilter, CatalogueRepositoryPort, Stored } from '../../domain/catalogue.repository.port';

export interface CrudHooks<Input> {
  /** Called before a create or update with the fields being written. Throw to refuse. */
  check?: (fields: Partial<Input>) => Promise<void>;
  /** Called before a delete. Throw to refuse (for example when something still uses it). */
  beforeDelete?: (id: string) => Promise<void>;
}

/** The same five operations for every catalogue kind, so the rules are written once. */
export class CatalogueCrud<Input> {
  constructor(
    readonly repo: CatalogueRepositoryPort<Input>,
    private readonly label: string,
    private readonly hooks: CrudHooks<Input> = {},
  ) {}

  list(f: CatalogueFilter) {
    return this.repo.list(f);
  }

  async get(id: string): Promise<Stored<Input>> {
    const found = await this.repo.findById(id);
    if (!found) throw AppError.notFound(`${this.label} not found`);
    return found;
  }

  async create(input: Input): Promise<Stored<Input>> {
    await this.hooks.check?.(input);
    try {
      return await this.repo.create(input);
    } catch (err) {
      if (isDuplicateKey(err)) throw AppError.conflict(`You already have a ${this.label.toLowerCase()} with this name`, 'ALREADY_EXISTS');
      throw err;
    }
  }

  async update(id: string, patch: Partial<Input>): Promise<Stored<Input>> {
    await this.hooks.check?.(patch);
    try {
      const updated = await this.repo.update(id, patch);
      if (!updated) throw AppError.notFound(`${this.label} not found`);
      return updated;
    } catch (err) {
      if (isDuplicateKey(err)) throw AppError.conflict(`You already have a ${this.label.toLowerCase()} with this name`, 'ALREADY_EXISTS');
      throw err;
    }
  }

  async remove(id: string): Promise<void> {
    await this.get(id);
    await this.hooks.beforeDelete?.(id);
    await this.repo.delete(id);
  }
}
