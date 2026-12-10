import type { LeadSource, LeadStatus } from '@toursaas/contracts';
import type { Lead, LeadPatch, NewLead, NewNote } from './lead.entity';

/** Restricts everything to leads this person created or is assigned. Sales staff get this. */
export interface LeadScope {
  userId: string;
}

export interface LeadFilter {
  status?: LeadStatus | 'open';
  assignedTo?: string;
  customerId?: string;
  source?: LeadSource;
  /** Enquiries created in [from, to). Either bound may be omitted. */
  created?: { from?: Date; to?: Date };
  /** Free text over destination and code, plus the customers whose details matched. */
  search?: { text: string; customerIds: string[] };
  /** Open leads whose follow-up falls in [from, to). Either bound may be omitted. */
  followUp?: { from?: Date; to?: Date };
  scope?: LeadScope;
}

export interface LeadRepositoryPort {
  create(lead: NewLead): Promise<Lead>;
  findById(id: string, scope?: LeadScope): Promise<Lead | null>;
  list(filter: LeadFilter, page: number, limit: number): Promise<{ items: Lead[]; total: number }>;
  update(id: string, patch: LeadPatch, scope?: LeadScope): Promise<Lead | null>;
  /** Sets the status and appends the status note in one write. */
  changeStatus(
    id: string,
    change: { status: LeadStatus; lostReason: string; clearFollowUp: boolean; note: NewNote },
    scope?: LeadScope,
  ): Promise<Lead | null>;
  addNote(id: string, note: NewNote, scope?: LeadScope): Promise<Lead | null>;
  delete(id: string, scope?: LeadScope): Promise<boolean>;
  countByStatus(scope?: LeadScope): Promise<Record<LeadStatus, number>>;
  /** Open leads with a follow-up in [from, to). */
  countFollowUps(range: { from?: Date; to?: Date }, scope?: LeadScope): Promise<number>;
}
