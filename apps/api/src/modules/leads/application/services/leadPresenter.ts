import type { LeadDto, LeadListItemDto } from '@toursaas/contracts';
import type { CustomersPublicContract } from '@/modules/customers/customers.public';
import type { Lead } from '../../domain/lead.entity';
import type { MemberDirectory } from './memberDirectory';

/** Turns stored leads into what the screens need: customer name and phone, and who it is assigned to. */
export class LeadPresenter {
  constructor(
    private readonly customers: CustomersPublicContract,
    private readonly members: MemberDirectory,
  ) {}

  async list(leads: Lead[]): Promise<LeadListItemDto[]> {
    if (leads.length === 0) return [];
    const [customers, members] = await Promise.all([
      this.customers.getMany([...new Set(leads.map((l) => l.customerId))]),
      this.members.byUserId(),
    ]);
    const byCustomer = new Map(customers.map((c) => [c.id, c]));
    return leads.map((l) => {
      const c = byCustomer.get(l.customerId);
      return {
        id: l.id,
        code: l.code,
        customer: c ?? { id: l.customerId, name: 'Unknown customer', phone: '' },
        destination: l.destination,
        travel_date: l.travelDate,
        nights: l.nights,
        adults: l.adults,
        children: l.children,
        budget_paise: l.budgetPaise,
        source: l.source,
        status: l.status,
        lost_reason: l.lostReason,
        assigned_to: l.assignedTo
          ? { user_id: l.assignedTo, name: members.get(l.assignedTo)?.name ?? 'Former team member' }
          : null,
        next_follow_up_at: l.nextFollowUpAt ? l.nextFollowUpAt.toISOString() : null,
        created_at: l.createdAt.toISOString(),
        updated_at: l.updatedAt.toISOString(),
      };
    });
  }

  async detail(lead: Lead): Promise<LeadDto> {
    const [item] = await this.list([lead]);
    return {
      ...item!,
      notes: lead.notes.map((n) => ({ id: n.id, kind: n.kind, text: n.text, by_name: n.byName, at: n.at.toISOString() })),
    };
  }
}
