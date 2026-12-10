import type { AgencyProfileFields } from '../domain/agencyProfile.entity';
import { EMPTY_PROFILE } from '../domain/agencyProfile.entity';
import type { AgencyProfileRepositoryPort } from '../domain/agencyProfile.repository.port';
import { isDuplicateKey } from '@/shared/db/mongoErrors';
import { AgencyProfileModel } from './agencyProfile.schema';

const KEYS = Object.keys(EMPTY_PROFILE) as (keyof AgencyProfileFields)[];

const toFields = (doc: Record<string, unknown>): AgencyProfileFields => {
  const out = { ...EMPTY_PROFILE };
  for (const k of KEYS) if (typeof doc[k] === 'string') out[k] = doc[k] as string;
  return out;
};

export class MongoAgencyProfileRepository implements AgencyProfileRepositoryPort {
  async get(): Promise<AgencyProfileFields | null> {
    const doc = await AgencyProfileModel.findOne().lean();
    return doc ? toFields(doc as Record<string, unknown>) : null;
  }

  async save(patch: Partial<AgencyProfileFields>): Promise<AgencyProfileFields> {
    const apply = async () => {
      const existing = await AgencyProfileModel.findOne();
      if (existing) {
        existing.set(patch);
        await existing.save();
        return existing;
      }
      return AgencyProfileModel.create(patch);
    };
    try {
      return toFields((await apply()).toObject());
    } catch (err) {
      // Two first saves at once: the unique index lets one in; the other updates it.
      if (!isDuplicateKey(err)) throw err;
      return toFields((await apply()).toObject());
    }
  }
}
