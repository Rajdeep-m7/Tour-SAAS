import type { LeadSource, LeadStatus } from '@toursaas/contracts';

export interface LeadNote {
  id: string;
  kind: 'note' | 'status' | 'system';
  text: string;
  byName: string;
  at: Date;
}

export interface Lead {
  id: string;
  code: string;
  customerId: string;
  destination: string;
  /** Calendar date, YYYY-MM-DD. */
  travelDate: string | null;
  nights: number | null;
  adults: number;
  children: number;
  budgetPaise: number | null;
  source: LeadSource;
  status: LeadStatus;
  lostReason: string;
  /** User id of the person working on it. */
  assignedTo: string | null;
  nextFollowUpAt: Date | null;
  createdBy: string;
  notes: LeadNote[];
  createdAt: Date;
  updatedAt: Date;
}

export interface NewLead {
  /** The agency's number letters, so the lead gets a code like HE-LD-00001. */
  codePrefix: string;
  customerId: string;
  destination: string;
  travelDate: string | null;
  nights: number | null;
  adults: number;
  children: number;
  budgetPaise: number | null;
  source: LeadSource;
  assignedTo: string | null;
  nextFollowUpAt: Date | null;
  createdBy: string;
  firstNote?: { text: string; byName: string };
}

export type LeadPatch = Partial<
  Pick<
    Lead,
    'destination' | 'travelDate' | 'nights' | 'adults' | 'children' | 'budgetPaise' | 'source' | 'assignedTo' | 'nextFollowUpAt'
  >
>;

export type NewNote = Pick<LeadNote, 'kind' | 'text' | 'byName'>;
