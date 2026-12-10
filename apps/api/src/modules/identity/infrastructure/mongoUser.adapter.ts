import { isValidObjectId, type HydratedDocument } from 'mongoose';
import type { User } from '../domain/user.entity';
import type { UserRepositoryPort } from '../domain/user.repository.port';
import { UserModel, type UserDoc } from './user.schema';

const toEntity = (doc: HydratedDocument<UserDoc>): User => ({
  id: doc.id as string,
  phone: doc.phone_e164,
  name: doc.name ?? null,
  status: doc.status ?? 'active',
  lastLoginAt: doc.last_login_at ?? null,
});

export class MongoUserRepository implements UserRepositoryPort {
  async findById(id: string): Promise<User | null> {
    if (!isValidObjectId(id)) return null;
    const doc = await UserModel.findById(id);
    return doc ? toEntity(doc) : null;
  }

  async findByIds(ids: string[]): Promise<User[]> {
    const docs = await UserModel.find({ _id: { $in: ids.filter((i) => isValidObjectId(i)) } });
    return docs.map(toEntity);
  }

  async findByPhone(phone: string): Promise<User | null> {
    const doc = await UserModel.findOne({ phone_e164: phone });
    return doc ? toEntity(doc) : null;
  }

  async upsertByPhone(phone: string): Promise<User> {
    const doc = await UserModel.findOneAndUpdate(
      { phone_e164: phone },
      { $setOnInsert: { phone_e164: phone } },
      { upsert: true, new: true },
    );
    return toEntity(doc);
  }

  async markLoggedIn(id: string, at: Date): Promise<void> {
    await UserModel.updateOne({ _id: id }, { last_login_at: at });
  }
}
