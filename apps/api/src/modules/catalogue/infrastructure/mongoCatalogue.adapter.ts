import { isValidObjectId, Types, type FilterQuery, type Model } from 'mongoose';
import type { CatalogueFilter, CatalogueRepositoryPort, Stored } from '../domain/catalogue.repository.port';

type AnyModel = Model<Record<string, unknown>>;

const HIDDEN = new Set(['__v', 'org_id', 'updatedAt']);

/** A lean Mongo document to plain data: ids become strings, internal fields are dropped. */
const plain = (v: unknown): unknown => {
  if (v instanceof Types.ObjectId) return v.toString();
  if (v instanceof Date) return v;
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).filter(([k]) => !HIDDEN.has(k)).map(([k, x]) => [k, plain(x)]));
  }
  return v;
};

const toStored = <Input>(doc: Record<string, unknown>): Stored<Input> => {
  const { _id, ...rest } = plain(doc) as Record<string, unknown>;
  return { id: String(_id), ...rest } as Stored<Input>;
};

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export interface CatalogueMongoOptions {
  /** Fields a text search looks at. */
  searchFields: string[];
  /** Kinds that belong to a destination can be filtered by it. */
  hasDestination: boolean;
  /** Extra filters this kind supports: query name to a Mongo condition for the given value. */
  filters?: Record<string, (value: string) => Record<string, unknown>>;
}

/** One adapter for every catalogue kind; only the model and the options differ. */
export class MongoCatalogueRepository<Input> implements CatalogueRepositoryPort<Input> {
  constructor(
    private readonly model: AnyModel,
    private readonly opts: CatalogueMongoOptions,
  ) {}

  private filter(f: Pick<CatalogueFilter, 'q' | 'active' | 'destinationId' | 'extra'>): FilterQuery<Record<string, unknown>> {
    const and: FilterQuery<Record<string, unknown>>[] = [];
    if (f.active !== undefined) and.push({ is_active: f.active });
    if (f.destinationId && this.opts.hasDestination) and.push({ destination_id: f.destinationId });
    for (const [name, value] of Object.entries(f.extra ?? {})) {
      const build = this.opts.filters?.[name];
      if (build && value !== '') and.push(build(value));
    }
    if (f.q?.trim()) {
      const rx = new RegExp(escapeRegex(f.q.trim()), 'i');
      and.push({ $or: this.opts.searchFields.map((field) => ({ [field]: rx })) });
    }
    return and.length ? { $and: and } : {};
  }

  async list(f: CatalogueFilter) {
    const q = this.filter(f);
    const [docs, total] = await Promise.all([
      this.model.find(q).sort({ name: 1, from_point: 1, _id: 1 }).skip((f.page - 1) * f.limit).limit(f.limit).lean(),
      this.model.countDocuments(q),
    ]);
    return { items: docs.map((d) => toStored<Input>(d as Record<string, unknown>)), total };
  }

  async findById(id: string) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findById(id).lean();
    return doc ? toStored<Input>(doc as Record<string, unknown>) : null;
  }

  async findByIds(ids: string[]) {
    const valid = ids.filter((i) => isValidObjectId(i));
    if (valid.length === 0) return [];
    const docs = await this.model.find({ _id: { $in: valid } }).lean();
    return docs.map((d) => toStored<Input>(d as Record<string, unknown>));
  }

  async create(input: Input) {
    const doc = await this.model.create(input as Record<string, unknown>);
    return toStored<Input>(doc.toObject() as Record<string, unknown>);
  }

  async update(id: string, patch: Partial<Input>) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findOneAndUpdate({ _id: id }, { $set: patch as Record<string, unknown> }, { new: true, runValidators: true }).lean();
    return doc ? toStored<Input>(doc as Record<string, unknown>) : null;
  }

  async delete(id: string) {
    if (!isValidObjectId(id)) return false;
    return (await this.model.deleteOne({ _id: id })).deletedCount === 1;
  }

  countReferencing(path: string, id: string) {
    if (!isValidObjectId(id)) return Promise.resolve(0);
    return this.model.countDocuments({ [path]: id });
  }
}
