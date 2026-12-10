import { isValidObjectId, type HydratedDocument } from 'mongoose';
import type { LimitOverride, LimitOverrides } from '@toursaas/contracts';
import type { NewOrganization, Organization, OrganizationStatus, PlanKey } from '../domain/organization.entity';
import type { OrganizationCounts, OrganizationFilter, OrganizationRepositoryPort } from '../domain/organization.repository.port';
import { OrganizationModel, type OrganizationDoc } from './organization.schema';

const toEntity = (doc: HydratedDocument<OrganizationDoc>): Organization => ({
  id: doc.id as string,
  name: doc.name,
  slug: doc.slug,
  planKey: doc.plan_key ?? 'free',
  planEndsAt: doc.plan_ends_at ?? null,
  status: doc.status ?? 'active',
  codePrefix: doc.code_prefix ?? null,
  createdAt: doc.createdAt,
  adminNote: doc.admin_note ?? null,
  limitOverrides: {
    itinerariesPerMonth: fromStored(doc.limit_overrides?.itineraries_per_month),
    members: fromStored(doc.limit_overrides?.members),
  },
});

const fromStored = (n: number | null | undefined): LimitOverride => (n === null || n === undefined ? null : n === 0 ? 'unlimited' : n);
const toStored = (o: LimitOverride): number | null => (o === null ? null : o === 'unlimited' ? 0 : o);

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class MongoOrganizationRepository implements OrganizationRepositoryPort {
  async create(org: NewOrganization): Promise<Organization> {
    return toEntity(await OrganizationModel.create({ name: org.name, slug: org.slug, code_prefix: org.codePrefix }));
  }

  async findById(id: string): Promise<Organization | null> {
    if (!isValidObjectId(id)) return null;
    const doc = await OrganizationModel.findById(id);
    return doc ? toEntity(doc) : null;
  }

  async findActiveByIds(ids: string[]): Promise<Organization[]> {
    const valid = ids.filter((id) => isValidObjectId(id));
    const docs = await OrganizationModel.find({ _id: { $in: valid }, status: 'active' });
    return docs.map(toEntity);
  }

  async list(filter: OrganizationFilter, page: number, limit: number): Promise<{ items: Organization[]; total: number }> {
    const where: Record<string, unknown> = {};
    if (filter.q) where.name = { $regex: escapeRegex(filter.q), $options: 'i' };
    if (filter.status) where.status = filter.status;
    if (filter.plan) where.plan_key = filter.plan;
    if (filter.paid) where.plan_key = filter.plan ?? { $ne: 'free' };
    if (filter.endsAfter || filter.endsBefore) {
      where.plan_ends_at = {
        ...(filter.endsAfter ? { $gt: filter.endsAfter } : {}),
        ...(filter.endsBefore ? { $lte: filter.endsBefore } : {}),
      };
    }
    // Ties always fall back to newest, so paging never repeats or skips a row.
    const sort: Record<string, 1 | -1> =
      filter.sort === 'name' ? { name: 1, _id: 1 } : filter.sort === 'ends_soon' ? { plan_ends_at: 1, _id: 1 } : { createdAt: -1, _id: -1 };
    const [docs, total] = await Promise.all([
      OrganizationModel.find(where).collation({ locale: 'en', strength: 2 }).sort(sort).skip((page - 1) * limit).limit(limit),
      OrganizationModel.countDocuments(where),
    ]);
    return { items: docs.map(toEntity), total };
  }

  async counts(): Promise<OrganizationCounts> {
    const [byStatus, byPlan] = await Promise.all([
      OrganizationModel.aggregate<{ _id: string; n: number }>([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
      OrganizationModel.aggregate<{ _id: string; n: number }>([{ $group: { _id: '$plan_key', n: { $sum: 1 } } }]),
    ]);
    const status = { active: 0, suspended: 0 };
    const plan = { free: 0, individual: 0, enterprise: 0 };
    for (const r of byStatus) if (r._id in status) status[r._id as OrganizationStatus] = r.n;
    // Agencies saved before plans existed have no plan, and are on Free.
    for (const r of byPlan) plan[(r._id in plan ? r._id : 'free') as PlanKey] += r.n;
    return { total: status.active + status.suspended, byStatus: status, byPlan: plan };
  }

  countCreatedSince(since: Date): Promise<number> {
    return OrganizationModel.countDocuments({ createdAt: { $gte: since } });
  }

  async setLimitOverrides(id: string, o: LimitOverrides): Promise<void> {
    if (!isValidObjectId(id)) return;
    await OrganizationModel.updateOne(
      { _id: id },
      { $set: { 'limit_overrides.itineraries_per_month': toStored(o.itinerariesPerMonth), 'limit_overrides.members': toStored(o.members) } },
    );
  }

  async setAdminNote(id: string, note: string | null): Promise<void> {
    if (!isValidObjectId(id)) return;
    await OrganizationModel.updateOne({ _id: id }, { $set: { admin_note: note } });
  }

  async setPlan(id: string, plan: PlanKey, endsAt: Date | null): Promise<void> {
    if (!isValidObjectId(id)) return;
    await OrganizationModel.updateOne({ _id: id }, { $set: { plan_key: plan, plan_ends_at: endsAt } });
  }

  async setStatus(id: string, status: OrganizationStatus): Promise<void> {
    if (!isValidObjectId(id)) return;
    await OrganizationModel.updateOne({ _id: id }, { $set: { status } });
  }

  async rename(id: string, name: string): Promise<void> {
    if (!isValidObjectId(id)) return;
    await OrganizationModel.updateOne({ _id: id }, { $set: { name } }, { runValidators: true });
  }

  async setCodePrefixIfMissing(id: string, prefix: string): Promise<void> {
    if (!isValidObjectId(id)) return;
    await OrganizationModel.updateOne({ _id: id, code_prefix: null }, { $set: { code_prefix: prefix } });
  }

  async delete(id: string): Promise<void> {
    await OrganizationModel.deleteOne({ _id: id });
  }
}
