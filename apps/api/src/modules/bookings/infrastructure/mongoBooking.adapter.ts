import { isValidObjectId, Types, type FilterQuery } from 'mongoose';
import type { BookingFilter, BookingTotals, BookingRepositoryPort, NewBooking, StoredBooking, StoredPayment } from '../domain/booking.repository.port';
import { BookingModel } from './booking.schema';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const toPayment = (p: Doc): StoredPayment => ({
  id: String(p._id), amount_paise: p.amount_paise, paid_on: p.paid_on, mode: p.mode,
  reference: p.reference ?? '', note: p.note ?? '', recordedBy: String(p.recorded_by ?? ''), createdAt: p.createdAt,
});

const toStored = (d: Doc): StoredBooking => ({
  id: String(d._id), code: d.code, status: d.status, itinerary_id: String(d.itinerary_id), itinerary_code: d.itinerary_code ?? '',
  title: d.title ?? '', customer_name: d.customer_name ?? '', customer_phone: d.customer_phone ?? '', destination_name: d.destination_name ?? '',
  start_date: d.start_date ?? null, end_date: d.end_date ?? null, nights: d.nights ?? 0, adults: d.adults ?? 0, children: d.children ?? 0,
  option_name: d.option_name ?? null, total_paise: d.total_paise, paid_paise: d.paid_paise ?? 0, notes: d.notes ?? '',
  cancel_reason: d.cancel_reason ?? null,
  schedule: (d.schedule ?? []).map((s: Doc) => ({ label: s.label, due_date: s.due_date ?? null, amount_paise: s.amount_paise })),
  payments: (d.payments ?? []).map(toPayment),
  next_due_date: d.next_due_date ?? null, ownerId: String(d.owner_id ?? ''), createdBy: String(d.created_by ?? ''), createdAt: d.createdAt,
});

const OPEN = ['confirmed', 'completed'];

export class MongoBookingRepository implements BookingRepositoryPort {
  private filter(f: BookingFilter): FilterQuery<Doc> {
    const and: FilterQuery<Doc>[] = [];
    if (f.status) and.push({ status: f.status });
    if (f.ownerId) and.push({ owner_id: f.ownerId });
    if (f.from) and.push({ start_date: { $gte: f.from } });
    if (f.to) and.push({ start_date: { $lte: f.to } });
    if (f.payment === 'unpaid') and.push({ paid_paise: 0 });
    if (f.payment === 'part_paid') and.push({ paid_paise: { $gt: 0 } }, { $expr: { $lt: ['$paid_paise', '$total_paise'] } });
    if (f.payment === 'paid') and.push({ $expr: { $gte: ['$paid_paise', '$total_paise'] } });
    if (f.payment === 'overdue') {
      and.push({ status: { $in: OPEN }, next_due_date: { $ne: null, $lt: f.today } }, { $expr: { $lt: ['$paid_paise', '$total_paise'] } });
    }
    if (f.q?.trim()) {
      const rx = new RegExp(escapeRegex(f.q.trim()), 'i');
      and.push({ $or: [{ code: rx }, { itinerary_code: rx }, { title: rx }, { customer_name: rx }, { customer_phone: rx }, { destination_name: rx }] });
    }
    return and.length ? { $and: and } : {};
  }

  async list(f: BookingFilter) {
    const q = this.filter(f);
    const [docs, total] = await Promise.all([
      BookingModel.find(q).sort({ createdAt: -1, _id: -1 }).skip((f.page - 1) * f.limit).limit(f.limit).lean(),
      BookingModel.countDocuments(q),
    ]);
    return { items: docs.map((d) => toStored(d as Doc)), total };
  }

  async findById(id: string) {
    if (!isValidObjectId(id)) return null;
    const d = await BookingModel.findById(id).lean();
    return d ? toStored(d as Doc) : null;
  }

  async create(b: NewBooking) {
    const { ownerId, createdBy, ...rest } = b;
    const doc = await BookingModel.create({ ...rest, owner_id: ownerId, created_by: createdBy });
    return toStored(doc.toObject() as Doc);
  }

  async update(id: string, patch: Parameters<BookingRepositoryPort['update']>[1]) {
    if (!isValidObjectId(id)) return null;
    const d = await BookingModel.findOneAndUpdate({ _id: id, status: { $in: OPEN } }, { $set: patch }, { new: true, runValidators: true }).lean();
    return d ? toStored(d as Doc) : null;
  }

  async addPayment(id: string, p: Omit<StoredPayment, 'id' | 'createdAt'>) {
    if (!isValidObjectId(id)) return null;
    const d = await BookingModel.findOneAndUpdate(
      // The balance check lives in the filter, so two people paying at once cannot overpay.
      { _id: id, status: { $in: OPEN }, $expr: { $lte: [{ $add: ['$paid_paise', p.amount_paise] }, '$total_paise'] } },
      {
        $push: { payments: { amount_paise: p.amount_paise, paid_on: p.paid_on, mode: p.mode, reference: p.reference, note: p.note, recorded_by: p.recordedBy } },
        $inc: { paid_paise: p.amount_paise },
      },
      { new: true },
    ).lean();
    return d ? toStored(d as Doc) : null;
  }

  async removePayment(id: string, paymentId: string) {
    if (!isValidObjectId(id) || !isValidObjectId(paymentId)) return null;
    const current = await BookingModel.findOne({ _id: id, status: { $in: OPEN }, 'payments._id': paymentId }).lean();
    const pay = (current as Doc | null)?.payments?.find((x: Doc) => String(x._id) === paymentId);
    if (!pay) return null;
    const d = await BookingModel.findOneAndUpdate(
      { _id: id, status: { $in: OPEN }, payments: { $elemMatch: { _id: new Types.ObjectId(paymentId) } } },
      { $pull: { payments: { _id: new Types.ObjectId(paymentId) } }, $inc: { paid_paise: -pay.amount_paise } },
      { new: true },
    ).lean();
    return d ? toStored(d as Doc) : null;
  }

  async listDueBy(date: string, ownerId: string | undefined, limit: number) {
    const docs = await BookingModel.find({
      status: { $in: OPEN },
      next_due_date: { $ne: null, $lte: date },
      $expr: { $lt: ['$paid_paise', '$total_paise'] },
      ...(ownerId ? { owner_id: ownerId } : {}),
    })
      .sort({ next_due_date: 1, _id: 1 })
      .limit(limit)
      .lean();
    return docs.map((d) => toStored(d as Doc));
  }

  async summarize(ownerId: string | undefined, today: string, monthStart: string): Promise<BookingTotals> {
    const match = ownerId ? [{ $match: { owner_id: new Types.ObjectId(ownerId) } }] : [];
    const live = { status: { $in: OPEN } };
    const [r] = await BookingModel.aggregate<Record<string, { _id: string | null; n?: number; booked?: number; paid?: number; due?: number; month?: number }[]>>([
      ...match,
      {
        $facet: {
          byStatus: [{ $group: { _id: '$status', n: { $sum: 1 } } }],
          money: [{ $match: live }, { $group: { _id: null, booked: { $sum: '$total_paise' }, paid: { $sum: '$paid_paise' } } }],
          overdue: [
            { $match: { ...live, next_due_date: { $ne: null, $lt: today } } },
            { $match: { $expr: { $lt: ['$paid_paise', '$total_paise'] } } },
            { $group: { _id: null, n: { $sum: 1 }, due: { $sum: { $subtract: ['$total_paise', '$paid_paise'] } } } },
          ],
          month: [
            { $match: live },
            { $unwind: '$payments' },
            { $match: { 'payments.paid_on': { $gte: monthStart, $lte: today } } },
            { $group: { _id: null, month: { $sum: '$payments.amount_paise' } } },
          ],
        },
      },
    ]);
    const n = (status: string) => r?.byStatus?.find((x) => x._id === status)?.n ?? 0;
    return {
      confirmed: n('confirmed'), completed: n('completed'), cancelled: n('cancelled'),
      booked_paise: r?.money?.[0]?.booked ?? 0, collected_paise: r?.money?.[0]?.paid ?? 0,
      collected_this_month_paise: r?.month?.[0]?.month ?? 0,
      overdue_count: r?.overdue?.[0]?.n ?? 0, overdue_paise: r?.overdue?.[0]?.due ?? 0,
    };
  }

  async listStartingBetween(from: string, to: string, ownerId: string | undefined, limit: number) {
    const docs = await BookingModel.find({ status: 'confirmed', start_date: { $gte: from, $lte: to }, ...(ownerId ? { owner_id: ownerId } : {}) })
      .sort({ start_date: 1, _id: 1 })
      .limit(limit)
      .lean();
    return docs.map((d) => toStored(d as Doc));
  }

  async setNextDue(id: string, nextDue: string | null) {
    await BookingModel.updateOne({ _id: id }, { $set: { next_due_date: nextDue } });
  }

  async transition(id: string, to: 'completed' | 'cancelled', reason?: string) {
    if (!isValidObjectId(id)) return null;
    const set: Doc = { status: to };
    if (to === 'cancelled') {
      set.cancel_reason = reason ?? '';
      set.next_due_date = null;
    }
    const d = await BookingModel.findOneAndUpdate({ _id: id, status: 'confirmed' }, { $set: set }, { new: true }).lean();
    return d ? toStored(d as Doc) : null;
  }
}
