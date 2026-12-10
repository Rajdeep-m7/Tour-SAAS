import { isValidObjectId, type HydratedDocument } from 'mongoose';
import type { Customer, CustomerPatch, NewCustomer } from '../domain/customer.entity';
import type { CustomerRepositoryPort } from '../domain/customer.repository.port';
import { CustomerModel, type CustomerDoc } from './customer.schema';

const toEntity = (d: HydratedDocument<CustomerDoc>): Customer => ({
  id: d.id as string,
  name: d.name,
  phone: d.phone_e164,
  email: d.email ?? '',
  city: d.city ?? '',
  notes: d.notes ?? '',
  createdAt: (d as unknown as { createdAt: Date }).createdAt,
});

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const searchFilter = (q?: string) => {
  const term = q?.trim();
  if (!term) return {};
  const rx = new RegExp(escapeRegex(term), 'i');
  const or: Record<string, unknown>[] = [{ name: rx }, { email: rx }, { city: rx }];
  // Only text that looks like a phone number is matched against phones, so "L-00001" (a lead
  // code) does not pull in customers whose number contains 00001. Spaces and +91 are ignored.
  const digits = term.replace(/\D/g, '');
  if (/^[\d\s+\-()]+$/.test(term) && digits.length >= 3) or.push({ phone_e164: new RegExp(escapeRegex(digits)) });
  return { $or: or };
};

export class MongoCustomerRepository implements CustomerRepositoryPort {
  async create(c: NewCustomer): Promise<Customer> {
    return toEntity(await CustomerModel.create({ name: c.name, phone_e164: c.phone, email: c.email, city: c.city, notes: c.notes }));
  }

  async findById(id: string): Promise<Customer | null> {
    if (!isValidObjectId(id)) return null;
    const d = await CustomerModel.findById(id);
    return d ? toEntity(d) : null;
  }

  async findByIds(ids: string[]): Promise<Customer[]> {
    const valid = ids.filter((i) => isValidObjectId(i));
    if (valid.length === 0) return [];
    return (await CustomerModel.find({ _id: { $in: valid } })).map(toEntity);
  }

  async findByPhone(phone: string): Promise<Customer | null> {
    const d = await CustomerModel.findOne({ phone_e164: phone });
    return d ? toEntity(d) : null;
  }

  async list(opts: { q?: string; page: number; limit: number }) {
    const filter = searchFilter(opts.q);
    const [docs, total] = await Promise.all([
      CustomerModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((opts.page - 1) * opts.limit)
        .limit(opts.limit),
      CustomerModel.countDocuments(filter),
    ]);
    return { items: docs.map(toEntity), total };
  }

  async searchIds(q: string, cap = 200): Promise<string[]> {
    const docs = await CustomerModel.find(searchFilter(q)).select('_id').limit(cap).lean();
    return docs.map((d) => String(d._id));
  }

  async update(id: string, patch: CustomerPatch): Promise<Customer | null> {
    if (!isValidObjectId(id)) return null;
    const d = await CustomerModel.findOneAndUpdate({ _id: id }, { $set: patch }, { new: true, runValidators: true });
    return d ? toEntity(d) : null;
  }
}
