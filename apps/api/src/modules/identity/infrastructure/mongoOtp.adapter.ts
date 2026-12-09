import type { HydratedDocument } from 'mongoose';
import type { OtpRecord } from '../domain/otp.entity';
import type { OtpRepositoryPort } from '../domain/otp.repository.port';
import { OtpModel, type OtpDoc } from './otp.schema';

const toEntity = (doc: HydratedDocument<OtpDoc>): OtpRecord => ({
  id: doc.id as string,
  phone: doc.phone_e164,
  codeHash: doc.code_hash,
  attempts: doc.attempts ?? 0,
  createdAt: doc.created_at,
  expiresAt: doc.expires_at,
});

export class MongoOtpRepository implements OtpRepositoryPort {
  async findByPhone(phone: string): Promise<OtpRecord | null> {
    const doc = await OtpModel.findOne({ phone_e164: phone });
    return doc ? toEntity(doc) : null;
  }

  async save(code: { phone: string; codeHash: string; createdAt: Date; expiresAt: Date }): Promise<void> {
    await OtpModel.findOneAndUpdate(
      { phone_e164: code.phone },
      { code_hash: code.codeHash, attempts: 0, created_at: code.createdAt, expires_at: code.expiresAt },
      { upsert: true },
    );
  }

  async registerAttempt(phone: string, now: Date, maxAttempts: number): Promise<OtpRecord | null> {
    const doc = await OtpModel.findOneAndUpdate(
      { phone_e164: phone, expires_at: { $gt: now }, attempts: { $lt: maxAttempts } },
      { $inc: { attempts: 1 } },
      { new: true },
    );
    return doc ? toEntity(doc) : null;
  }

  async consume(id: string, codeHash: string): Promise<boolean> {
    const res = await OtpModel.deleteOne({ _id: id, code_hash: codeHash });
    return res.deletedCount === 1;
  }
}
