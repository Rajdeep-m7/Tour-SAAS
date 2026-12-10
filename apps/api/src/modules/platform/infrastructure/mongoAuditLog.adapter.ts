import { isValidObjectId, type HydratedDocument } from 'mongoose';
import type { AuditEntry, AuditLogPort, NewAuditEntry } from '../domain/audit';
import { AuditLogModel, type AuditLogDoc } from './auditLog.schema';

const toEntity = (d: HydratedDocument<AuditLogDoc>): AuditEntry => ({
  id: d.id as string,
  action: d.action,
  by: d.by,
  orgId: d.org_id.toString(),
  orgName: d.org_name,
  summary: d.summary,
  note: d.note ?? null,
  at: d.at ?? new Date(0),
});

export class MongoAuditLog implements AuditLogPort {
  async add(e: NewAuditEntry): Promise<AuditEntry> {
    return toEntity(
      await AuditLogModel.create({ action: e.action, by: e.by, org_id: e.orgId, org_name: e.orgName, summary: e.summary, note: e.note }),
    );
  }

  async list(filter: { orgId?: string }, page: number, limit: number): Promise<{ items: AuditEntry[]; total: number }> {
    // An id that cannot exist has no history, rather than being an error.
    if (filter.orgId && !isValidObjectId(filter.orgId)) return { items: [], total: 0 };
    const where = filter.orgId ? { org_id: filter.orgId } : {};
    const [docs, total] = await Promise.all([
      AuditLogModel.find(where).sort({ at: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
      AuditLogModel.countDocuments(where),
    ]);
    return { items: docs.map(toEntity), total };
  }
}
