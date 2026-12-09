import { isValidObjectId, type HydratedDocument } from 'mongoose';
import type { RoleKey } from '@toursaas/contracts';
import { withTenant } from '@/shared/tenant/context';
import type { WithOrg } from '@/shared/tenant/plugin';
import type { Membership, NewMembership } from '../domain/membership.entity';
import type { MembershipRepositoryPort } from '../domain/membership.repository.port';
import { MembershipModel, type MembershipDoc } from './membership.schema';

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

  async deleteAllInAgency(orgId: string): Promise<void> {
    await MembershipModel.deleteMany({ org_id: orgId }).setOptions({ skipTenant: true });
  }
}
