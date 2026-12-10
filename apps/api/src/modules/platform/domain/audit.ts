import type { AuditAction } from '@toursaas/contracts';

/** One thing a platform admin did to an agency. Entries are only ever added, never changed. */
export interface AuditEntry {
  id: string;
  action: AuditAction;
  /** The admin's normalised mobile number. */
  by: string;
  orgId: string;
  /** The agency's name at the time, so the log still reads well if it is renamed or deleted. */
  orgName: string;
  summary: string;
  note: string | null;
  at: Date;
}

export type NewAuditEntry = Omit<AuditEntry, 'id' | 'at'>;

export interface AuditLogPort {
  add(entry: NewAuditEntry): Promise<AuditEntry>;
  /** Newest first. */
  list(filter: { orgId?: string }, page: number, limit: number): Promise<{ items: AuditEntry[]; total: number }>;
}

/** Proof that someone is a platform admin: a signed token, kept apart from agency sessions. */
export interface PlatformTokenPort {
  sign(phone: string): Promise<string>;
  /** Returns the phone, or throws AppError.unauthorized for anything wrong with the token. */
  verify(token: string): Promise<string>;
  readonly ttlSeconds: number;
}
