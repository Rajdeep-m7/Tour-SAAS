import { isValidObjectId, type HydratedDocument } from 'mongoose';
import type { NewOrganization, Organization } from '../domain/organization.entity';
import type { OrganizationRepositoryPort } from '../domain/organization.repository.port';
import { OrganizationModel, type OrganizationDoc } from './organization.schema';

const toEntity = (doc: HydratedDocument<OrganizationDoc>): Organization => ({
  id: doc.id as string,
  name: doc.name,
  slug: doc.slug,
  planKey: doc.plan_key ?? 'free',
  status: doc.status ?? 'active',
});

export class MongoOrganizationRepository implements OrganizationRepositoryPort {
  async create(org: NewOrganization): Promise<Organization> {
    return toEntity(await OrganizationModel.create({ name: org.name, slug: org.slug }));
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

  async delete(id: string): Promise<void> {
    await OrganizationModel.deleteOne({ _id: id });
  }
}
