/** A stored catalogue record: the fields the agency entered, plus identity and creation time. */
export type Stored<T> = T & { id: string; createdAt: Date };

export interface CatalogueFilter {
  /** Matches the record's name and a few descriptive fields. */
  q?: string;
  active?: boolean;
  destinationId?: string;
  /** Kind-specific filters by name (star, town, kind, ac, peak, vehicle_id). The adapter keeps the ones its kind supports. */
  extra?: Record<string, string>;
  page: number;
  limit: number;
}

/** One repository shape for every catalogue kind (destinations, hotels, vehicles, routes, activities). */
export interface CatalogueRepositoryPort<Input> {
  list(f: CatalogueFilter): Promise<{ items: Stored<Input>[]; total: number }>;
  findById(id: string): Promise<Stored<Input> | null>;
  findByIds(ids: string[]): Promise<Stored<Input>[]>;
  /** Throws a duplicate-key error if the agency already has one with this name. */
  create(input: Input): Promise<Stored<Input>>;
  update(id: string, patch: Partial<Input>): Promise<Stored<Input> | null>;
  delete(id: string): Promise<boolean>;
  /** How many records have `id` at `path` (e.g. "destination_id" or "prices.vehicle_id"). */
  countReferencing(path: string, id: string): Promise<number>;
}
