import type { LeadSummaryDto } from '@toursaas/contracts';
import type { AuthContext } from '@/shared/http/authenticate.middleware';

export interface LeadRef {
  id: string;
  code: string;
  customer: { name: string; phone: string };
  destination: string;
}

/** The only thing another module may import from `leads/`. */
export interface LeadsPublicContract {
  /** Counts by status and follow-ups due, limited to what this person may see. */
  summary(actor: Pick<AuthContext, 'userId' | 'role'>): Promise<LeadSummaryDto>;
  /** A lead this person may see, or null (including leads hidden from them). */
  findVisible(actor: Pick<AuthContext, 'userId' | 'role'>, id: string): Promise<LeadRef | null>;
}
