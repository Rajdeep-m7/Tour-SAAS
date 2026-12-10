import { isValidObjectId, Types, type FilterQuery } from 'mongoose';
import type { ItineraryInput } from '@toursaas/contracts';
import type { ItineraryStatus } from '@toursaas/contracts';
import type { ItineraryFilter, ItineraryRepositoryPort, StoredItinerary, StoredResponse } from '../domain/itinerary.repository.port';
import { ItineraryModel } from './itinerary.schema';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const HIDDEN = new Set(['__v', 'org_id', 'updatedAt', 'createdAt', 'created_by']);

const plain = (v: unknown): unknown => {
  if (v instanceof Types.ObjectId) return v.toString();
  if (v instanceof Date) return v;
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
  return v;
};

const toStored = (doc: Record<string, unknown>): StoredItinerary => {
  const { _id, created_by, createdAt, updatedAt, ...rest } = doc;
  const cleaned = Object.fromEntries(Object.entries(plain(rest) as Record<string, unknown>).filter(([k]) => !HIDDEN.has(k)));
  return { id: String(_id), createdBy: String(created_by ?? ''), createdAt: createdAt as Date, updatedAt: updatedAt as Date, ...cleaned } as unknown as StoredItinerary;
};

export class MongoItineraryRepository implements ItineraryRepositoryPort {
  private filter(f: Pick<ItineraryFilter, 'q' | 'status' | 'createdBy'>): FilterQuery<Record<string, unknown>> {
    const and: FilterQuery<Record<string, unknown>>[] = [];
    if (f.status) and.push({ status: f.status });
    if (f.createdBy) and.push({ created_by: f.createdBy });
    if (f.q?.trim()) {
      const rx = new RegExp(escapeRegex(f.q.trim()), 'i');
      and.push({ $or: [{ code: rx }, { title: rx }, { customer_name: rx }, { customer_phone: rx }] });
    }
    return and.length ? { $and: and } : {};
  }

  async list(f: ItineraryFilter) {
    const q = this.filter(f);
    const [docs, total] = await Promise.all([
      ItineraryModel.find(q).sort({ createdAt: -1, _id: -1 }).skip((f.page - 1) * f.limit).limit(f.limit).lean(),
      ItineraryModel.countDocuments(q),
    ]);
    return { items: docs.map((d) => toStored(d as Record<string, unknown>)), total };
  }

  async findById(id: string) {
    if (!isValidObjectId(id)) return null;
    const doc = await ItineraryModel.findById(id).lean();
    return doc ? toStored(doc as Record<string, unknown>) : null;
  }

  async create(input: ItineraryInput & { code: string; createdBy: string }) {
    const { createdBy, ...rest } = input;
    const doc = await ItineraryModel.create({ ...rest, created_by: createdBy });
    return toStored(doc.toObject() as Record<string, unknown>);
  }

  async update(id: string, patch: Partial<ItineraryInput>) {
    if (!isValidObjectId(id)) return null;
    const doc = await ItineraryModel.findOneAndUpdate({ _id: id }, { $set: patch }, { new: true, runValidators: true }).lean();
    return doc ? toStored(doc as Record<string, unknown>) : null;
  }

  async delete(id: string) {
    if (!isValidObjectId(id)) return false;
    return (await ItineraryModel.deleteOne({ _id: id })).deletedCount === 1;
  }

  async markShared(id: string, token: string, now: Date) {
    if (!isValidObjectId(id)) return null;
    const approved = { $eq: ['$status', 'approved'] };
    const doc = await ItineraryModel.findOneAndUpdate(
      { _id: id },
      [
        {
          $set: {
            share_token: { $ifNull: ['$share_token', token] },
            shared_at: { $ifNull: ['$shared_at', now] },
            status: { $cond: [approved, 'approved', 'shared'] },
            response: { $cond: [approved, '$response', null] },
          },
        },
      ],
      { new: true },
    ).lean();
    return doc ? toStored(doc as Record<string, unknown>) : null;
  }

  async findByShareToken(token: string) {
    const doc = await ItineraryModel.findOne({ share_token: token }).setOptions({ skipTenant: true }).lean();
    if (!doc) return null;
    return { itinerary: toStored(doc as Record<string, unknown>), orgId: String((doc as unknown as { org_id: unknown }).org_id) };
  }

  async recordResponse(id: string, status: ItineraryStatus, response: StoredResponse) {
    if (!isValidObjectId(id)) return null;
    const doc = await ItineraryModel.findOneAndUpdate(
      { _id: id, status: { $in: ['shared', 'changes_requested'] } },
      { $set: { status, response } },
      { new: true },
    ).lean();
    return doc ? toStored(doc as Record<string, unknown>) : null;
  }

  async listAnsweredSince(since: Date, createdBy: string | undefined, limit: number) {
    const docs = await ItineraryModel.find({ 'response.at': { $gte: since }, ...(createdBy ? { created_by: createdBy } : {}) })
      .sort({ 'response.at': -1 })
      .limit(limit)
      .lean();
    return docs.map((d) => toStored(d as Record<string, unknown>));
  }

  async countByStatus(createdBy?: string) {
    const rows = await ItineraryModel.aggregate<{ _id: string; n: number }>([
      ...(createdBy ? [{ $match: { created_by: new Types.ObjectId(createdBy) } }] : []),
      { $group: { _id: '$status', n: { $sum: 1 } } },
    ]);
    return Object.fromEntries(rows.map((r) => [r._id, r.n]));
  }

  countSince(since: Date) {
    return ItineraryModel.countDocuments({ createdAt: { $gte: since } });
  }
}
