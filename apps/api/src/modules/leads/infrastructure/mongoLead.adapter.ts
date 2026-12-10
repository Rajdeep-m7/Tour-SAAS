import { isValidObjectId, type FilterQuery, type HydratedDocument } from 'mongoose';
import { LEAD_STATUSES, OPEN_STATUSES, type LeadSource, type LeadStatus } from '@toursaas/contracts';
import { nextCode } from '@/shared/tenant/sequence';
import type { Lead, LeadNote, LeadPatch, NewLead, NewNote } from '../domain/lead.entity';
import type { LeadFilter, LeadRepositoryPort, LeadScope } from '../domain/lead.repository.port';
import { LeadModel, type LeadDoc } from './lead.schema';

type Doc = HydratedDocument<LeadDoc>;

const toEntity = (d: Doc): Lead => ({
  id: d.id as string,
  code: d.code,
  customerId: d.customer_id.toString(),
  destination: d.destination,
  travelDate: d.travel_date ?? null,
  nights: d.nights ?? null,
  adults: d.adults ?? 2,
  children: d.children ?? 0,
  budgetPaise: d.budget_paise ?? null,
  source: (d.source ?? 'manual') as LeadSource,
  status: (d.status ?? 'new') as LeadStatus,
  lostReason: d.lost_reason ?? '',
  assignedTo: d.assigned_to ? d.assigned_to.toString() : null,
  nextFollowUpAt: d.next_follow_up_at ?? null,
  createdBy: d.created_by.toString(),
  notes: d.notes.map(
    (n): LeadNote => ({ id: String(n._id), kind: n.kind, text: n.text, byName: n.by_name, at: n.at ?? new Date(0) }),
  ),
  createdAt: (d as unknown as { createdAt: Date }).createdAt,
  updatedAt: (d as unknown as { updatedAt: Date }).updatedAt,
});

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Sales scope: leads they created or were given. Always ANDed, never replaced by other filters. */
const scopeClause = (scope?: LeadScope): FilterQuery<LeadDoc>[] =>
  scope ? [{ $or: [{ assigned_to: scope.userId }, { created_by: scope.userId }] }] : [];

const idFilter = (id: string, scope?: LeadScope): FilterQuery<LeadDoc> | null =>
  isValidObjectId(id) ? { $and: [{ _id: id }, ...scopeClause(scope)] } : null;

const buildFilter = (f: LeadFilter): FilterQuery<LeadDoc> => {
  const and: FilterQuery<LeadDoc>[] = [...scopeClause(f.scope)];
  if (f.status === 'open') and.push({ status: { $in: OPEN_STATUSES as LeadStatus[] } });
  else if (f.status) and.push({ status: f.status });
  if (f.assignedTo === 'none') and.push({ assigned_to: null });
  else if (f.assignedTo) and.push(isValidObjectId(f.assignedTo) ? { assigned_to: f.assignedTo } : { _id: null });
  if (f.source) and.push({ source: f.source });
  if (f.created) {
    const range: Record<string, Date> = {};
    if (f.created.from) range.$gte = f.created.from;
    if (f.created.to) range.$lt = f.created.to;
    and.push({ createdAt: range });
  }
  if (f.customerId) and.push({ customer_id: f.customerId });
  if (f.search) {
    const rx = new RegExp(escapeRegex(f.search.text), 'i');
    and.push({ $or: [{ destination: rx }, { code: rx }, { customer_id: { $in: f.search.customerIds } }] });
  }
  if (f.followUp) {
    const range: Record<string, Date> = {};
    if (f.followUp.from) range.$gte = f.followUp.from;
    if (f.followUp.to) range.$lt = f.followUp.to;
    and.push({ next_follow_up_at: range }, { status: { $in: OPEN_STATUSES as LeadStatus[] } });
  }
  return and.length ? { $and: and } : {};
};

const noteDoc = (n: NewNote) => ({ kind: n.kind, text: n.text, by_name: n.byName, at: new Date() });

export class MongoLeadRepository implements LeadRepositoryPort {
  async create(l: NewLead): Promise<Lead> {
    const code = await nextCode('lead', `${l.codePrefix}-LD`);
    const doc = await LeadModel.create({
      code,
      customer_id: l.customerId,
      destination: l.destination,
      travel_date: l.travelDate,
      nights: l.nights,
      adults: l.adults,
      children: l.children,
      budget_paise: l.budgetPaise,
      source: l.source,
      assigned_to: l.assignedTo,
      next_follow_up_at: l.nextFollowUpAt,
      created_by: l.createdBy,
      notes: l.firstNote ? [noteDoc({ kind: 'note', ...l.firstNote })] : [],
    });
    return toEntity(doc);
  }

  async findById(id: string, scope?: LeadScope): Promise<Lead | null> {
    const filter = idFilter(id, scope);
    if (!filter) return null;
    const d = await LeadModel.findOne(filter);
    return d ? toEntity(d) : null;
  }

  async list(filter: LeadFilter, page: number, limit: number) {
    const q = buildFilter(filter);
    // Follow-up views are a to-do list: soonest first. Everything else: newest first.
    const sort: Record<string, 1 | -1> = filter.followUp ? { next_follow_up_at: 1, _id: 1 } : { createdAt: -1, _id: -1 };
    const [docs, total] = await Promise.all([
      LeadModel.find(q).sort(sort).skip((page - 1) * limit).limit(limit),
      LeadModel.countDocuments(q),
    ]);
    return { items: docs.map(toEntity), total };
  }

  async update(id: string, patch: LeadPatch, scope?: LeadScope): Promise<Lead | null> {
    const filter = idFilter(id, scope);
    if (!filter) return null;
    const set: Record<string, unknown> = {};
    if (patch.destination !== undefined) set.destination = patch.destination;
    if (patch.travelDate !== undefined) set.travel_date = patch.travelDate;
    if (patch.nights !== undefined) set.nights = patch.nights;
    if (patch.adults !== undefined) set.adults = patch.adults;
    if (patch.children !== undefined) set.children = patch.children;
    if (patch.budgetPaise !== undefined) set.budget_paise = patch.budgetPaise;
    if (patch.source !== undefined) set.source = patch.source;
    if (patch.assignedTo !== undefined) set.assigned_to = patch.assignedTo;
    if (patch.nextFollowUpAt !== undefined) set.next_follow_up_at = patch.nextFollowUpAt;
    const d = await LeadModel.findOneAndUpdate(filter, { $set: set }, { new: true, runValidators: true });
    return d ? toEntity(d) : null;
  }

  async changeStatus(
    id: string,
    c: { status: LeadStatus; lostReason: string; clearFollowUp: boolean; note: NewNote },
    scope?: LeadScope,
  ): Promise<Lead | null> {
    const filter = idFilter(id, scope);
    if (!filter) return null;
    const set: Record<string, unknown> = { status: c.status, lost_reason: c.lostReason };
    if (c.clearFollowUp) set.next_follow_up_at = null;
    const d = await LeadModel.findOneAndUpdate(filter, { $set: set, $push: { notes: noteDoc(c.note) } }, { new: true, runValidators: true });
    return d ? toEntity(d) : null;
  }

  async addNote(id: string, note: NewNote, scope?: LeadScope): Promise<Lead | null> {
    const filter = idFilter(id, scope);
    if (!filter) return null;
    const d = await LeadModel.findOneAndUpdate(filter, { $push: { notes: noteDoc(note) } }, { new: true, runValidators: true });
    return d ? toEntity(d) : null;
  }

  async delete(id: string, scope?: LeadScope): Promise<boolean> {
    const filter = idFilter(id, scope);
    if (!filter) return false;
    return (await LeadModel.deleteOne(filter)).deletedCount === 1;
  }

  async countByStatus(scope?: LeadScope): Promise<Record<LeadStatus, number>> {
    const clause = scopeClause(scope);
    const counts = await Promise.all(
      LEAD_STATUSES.map((status) => LeadModel.countDocuments({ $and: [{ status }, ...clause] })),
    );
    return Object.fromEntries(LEAD_STATUSES.map((s, i) => [s, counts[i]!])) as Record<LeadStatus, number>;
  }

  countFollowUps(range: { from?: Date; to?: Date }, scope?: LeadScope): Promise<number> {
    return LeadModel.countDocuments(buildFilter({ followUp: range, scope }));
  }
}
