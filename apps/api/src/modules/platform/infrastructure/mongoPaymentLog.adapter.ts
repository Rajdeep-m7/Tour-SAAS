import { isValidObjectId, type HydratedDocument } from 'mongoose';
import type { NewPayment, PaymentLogPort, PaymentRecord } from '../domain/payments';
import { PaymentModel, type PaymentDoc } from './payment.schema';

const toEntity = (d: HydratedDocument<PaymentDoc>): PaymentRecord => ({
  id: d.id as string,
  orgId: d.org_id.toString(),
  orgName: d.org_name,
  amountPaise: d.amount_paise,
  paidOn: d.paid_on,
  method: d.method,
  reference: d.reference ?? null,
  plan: d.plan,
  extendDays: d.extend_days,
  planEndsAt: d.plan_ends_at,
  recordedBy: d.recorded_by,
  at: d.at ?? new Date(0),
});

export class MongoPaymentLog implements PaymentLogPort {
  async add(p: NewPayment): Promise<PaymentRecord> {
    return toEntity(
      await PaymentModel.create({
        org_id: p.orgId,
        org_name: p.orgName,
        amount_paise: p.amountPaise,
        paid_on: p.paidOn,
        method: p.method,
        reference: p.reference,
        plan: p.plan,
        extend_days: p.extendDays,
        plan_ends_at: p.planEndsAt,
        recorded_by: p.recordedBy,
      }),
    );
  }

  async list(filter: { orgId?: string }, page: number, limit: number): Promise<{ items: PaymentRecord[]; total: number }> {
    if (filter.orgId && !isValidObjectId(filter.orgId)) return { items: [], total: 0 };
    const where = filter.orgId ? { org_id: filter.orgId } : {};
    const [docs, total] = await Promise.all([
      PaymentModel.find(where).sort({ paid_on: -1, at: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
      PaymentModel.countDocuments(where),
    ]);
    return { items: docs.map(toEntity), total };
  }

  async sumByMonth(months: string[]): Promise<Record<string, number>> {
    const out: Record<string, number> = Object.fromEntries(months.map((m) => [m, 0]));
    if (months.length === 0) return out;
    const rows = await PaymentModel.aggregate<{ _id: string; paise: number }>([
      { $match: { paid_on: { $gte: `${months[0]}-01`, $lte: `${months[months.length - 1]}-31` } } },
      { $group: { _id: { $substrBytes: ['$paid_on', 0, 7] }, paise: { $sum: '$amount_paise' } } },
    ]);
    for (const r of rows) if (r._id in out) out[r._id] = r.paise;
    return out;
  }

  async totalPaise(): Promise<number> {
    const rows = await PaymentModel.aggregate<{ paise: number }>([{ $group: { _id: null, paise: { $sum: '$amount_paise' } } }]);
    return rows[0]?.paise ?? 0;
  }
}
