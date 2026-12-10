import { isValidObjectId, Types, type HydratedDocument } from 'mongoose';
import type { RoleKey } from '@toursaas/contracts';
import { withTenant } from '@/shared/tenant/context';
import type { WithOrg } from '@/shared/tenant/plugin';
import type { Membership, NewMembership } from '../domain/membership.entity';
import type { MembershipRepositoryPort } from '../domain/membership.repository.port';
import { MembershipModel, type MembershipDoc } from './membership.schema';
import { UserModel } from './user.schema';

type Doc = HydratedDocument<MembershipDoc> & WithOrg;

const toEntity = (doc: Doc): Membership => ({
  id: doc.id as string,
  orgId: doc.org_id.toString(),
  userId: doc.user_id.toString(),
  role: doc.role_key as RoleKey,
  status: doc.status ?? 'active',
});

export class MongoMembershipRepository implements MembershipRepositoryPort {
  create(m: NewMembership): Promise<Membership> {
    return withTenant(m.orgId, async () => toEntity((await MembershipModel.create({ user_id: m.userId, role_key: m.role })) as Doc));
  }

  async findActive(userId: string, orgId: string): Promise<Membership | null> {
    if (!isValidObjectId(userId) || !isValidObjectId(orgId)) return null;
    const doc = await withTenant(orgId, () => MembershipModel.findOne({ user_id: userId, status: 'active' }));
    return doc ? toEntity(doc as Doc) : null;
  }

  async findActiveAcrossAgencies(userId: string): Promise<Membership[]> {
    if (!isValidObjectId(userId)) return [];
    // Deliberate cross-agency read: we do not know the agency yet.
    const docs = await MembershipModel.find({ user_id: userId, status: 'active' }).setOptions({ skipTenant: true });
    return docs.map((d) => toEntity(d as Doc));
  }

  async listInCurrentAgency(): Promise<Membership[]> {
    const docs = await MembershipModel.find().sort({ createdAt: 1 });
    return docs.map((d) => toEntity(d as Doc));
  }

  async countActiveByAgency(orgIds: string[]): Promise<Record<string, number>> {
    const ids = orgIds.filter((id) => isValidObjectId(id)).map((id) => new Types.ObjectId(id));
    if (ids.length === 0) return {};
    // Deliberate cross-agency read: the platform admin looks at every agency.
    const rows = await MembershipModel.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { org_id: { $in: ids }, status: 'active' } },
      { $group: { _id: '$org_id', n: { $sum: 1 } } },
    ]).option({ skipTenant: true });
    return Object.fromEntries(rows.map((r) => [r._id.toString(), r.n]));
  }

  async setStatusInAgency(orgId: string, userId: string, status: 'active' | 'disabled'): Promise<boolean> {
    if (!isValidObjectId(orgId) || !isValidObjectId(userId)) return false;
    const res = await withTenant(orgId, () => MembershipModel.updateOne({ user_id: userId }, { $set: { status } }));
    return res.matchedCount > 0;
  }

  async setRoleInAgency(orgId: string, userId: string, role: RoleKey): Promise<boolean> {
    if (!isValidObjectId(orgId) || !isValidObjectId(userId)) return false;
    const res = await withTenant(orgId, () => MembershipModel.updateOne({ user_id: userId }, { $set: { role_key: role } }));
    return res.matchedCount > 0;
  }

  async listInAgency(orgId: string): Promise<Membership[]> {
    if (!isValidObjectId(orgId)) return [];
    const docs = await withTenant(orgId, () => MembershipModel.find().sort({ createdAt: 1 }));
    return docs.map((d) => toEntity(d as Doc));
  }

  async lastLoginByAgency(orgIds: string[]): Promise<Record<string, Date>> {
    const ids = orgIds.filter((id) => isValidObjectId(id)).map((id) => new Types.ObjectId(id));
    if (ids.length === 0) return {};
    // Deliberate cross-agency read: the platform admin looks at every agency.
    const rows = await MembershipModel.aggregate<{ _id: Types.ObjectId; at: Date }>([
      { $match: { org_id: { $in: ids }, status: 'active' } },
      { $lookup: { from: UserModel.collection.name, localField: 'user_id', foreignField: '_id', as: 'u' } },
      { $unwind: '$u' },
      { $match: { 'u.last_login_at': { $ne: null } } },
      { $group: { _id: '$org_id', at: { $max: '$u.last_login_at' } } },
    ]).option({ skipTenant: true });
    return Object.fromEntries(rows.map((r) => [r._id.toString(), r.at]));
  }

  countAllActive(): Promise<number> {
    return MembershipModel.countDocuments({ status: 'active' }).setOptions({ skipTenant: true });
  }

  async deleteAllInAgency(orgId: string): Promise<void> {
    await MembershipModel.deleteMany({ org_id: orgId }).setOptions({ skipTenant: true });
  }
}
