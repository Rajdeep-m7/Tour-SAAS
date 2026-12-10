import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import {
  OPEN_STATUSES,
  type ChangeStatusBody,
  type CreateLeadBody,
  type LeadDto,
  type LeadListItemDto,
  type LeadListQuery,
  type LeadSummaryDto,
  type UpdateLeadBody,
} from '@toursaas/contracts';
import type { CustomersPublicContract } from '@/modules/customers/customers.public';
import { AppError } from '@/shared/errors/AppError';
import type { AuthContext } from '@/shared/http/authenticate.middleware';
import type { Lead, LeadPatch } from '../../domain/lead.entity';
import type { LeadFilter, LeadRepositoryPort, LeadScope } from '../../domain/lead.repository.port';
import { istDayRange } from '../services/dayRange';
import type { LeadPresenter } from '../services/leadPresenter';
import type { MemberDirectory } from '../services/memberDirectory';

type Actor = Pick<AuthContext, 'userId' | 'role'>;

/** Sales staff work their own leads: ones they made or that were assigned to them. */
export const scopeFor = (actor: Actor): LeadScope | undefined => (actor.role === 'sales' ? { userId: actor.userId } : undefined);

const loadOrFail = async (repo: LeadRepositoryPort, id: string, actor: Actor): Promise<Lead> => {
  const lead = await repo.findById(id, scopeFor(actor));
  // A lead outside the person's scope looks exactly like one that does not exist.
  if (!lead) throw AppError.notFound('Lead not found');
  return lead;
};

export class CreateLeadUseCase {
  constructor(
    private readonly repo: LeadRepositoryPort,
    private readonly customers: CustomersPublicContract,
    private readonly members: MemberDirectory,
    private readonly presenter: LeadPresenter,
    private readonly orgs: OrganizationsPublicContract,
  ) {}

  async execute(actor: Actor & Pick<AuthContext, 'orgId'>, body: CreateLeadBody): Promise<LeadDto> {
    const members = await this.members.byUserId();
    const me = members.get(actor.userId);

    let assignedTo = body.assigned_to;
    if (assignedTo && !members.get(assignedTo)?.active) throw AppError.badRequest('That person is not on your team', 'INVALID_ASSIGNEE');
    // A salesperson's own lead is theirs unless they hand it over.
    if (!assignedTo && actor.role === 'sales') assignedTo = actor.userId;

    const customer = body.customer_id
      ? await this.customers.getById(body.customer_id)
      : await this.customers.findOrCreate({ name: body.customer!.name, phone: body.customer!.phone, email: body.customer!.email });
    if (!customer) throw AppError.badRequest('Customer not found', 'CUSTOMER_NOT_FOUND');

    const lead = await this.repo.create({
      codePrefix: await this.orgs.getCodePrefix(actor.orgId),
      customerId: customer.id,
      destination: body.destination,
      travelDate: body.travel_date,
      nights: body.nights,
      adults: body.adults,
      children: body.children,
      budgetPaise: body.budget_paise,
      source: body.source,
      assignedTo,
      nextFollowUpAt: body.next_follow_up_at ? new Date(body.next_follow_up_at) : null,
      createdBy: actor.userId,
      firstNote: body.note ? { text: body.note, byName: me?.name ?? 'Team member' } : undefined,
    });
    return this.presenter.detail(lead);
  }
}

export class ListLeadsUseCase {
  constructor(
    private readonly repo: LeadRepositoryPort,
    private readonly customers: CustomersPublicContract,
    private readonly presenter: LeadPresenter,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(actor: Actor, q: LeadListQuery): Promise<{ items: LeadListItemDto[]; total: number; page: number; limit: number }> {
    const filter: LeadFilter = { scope: scopeFor(actor) };
    if (q.status) filter.status = q.status;
    if (q.assigned) filter.assignedTo = q.assigned === 'me' ? actor.userId : q.assigned;
    if (q.customer_id) filter.customerId = q.customer_id;
    if (q.source) filter.source = q.source;
    if (q.from || q.to) {
      // Whole India days, both ends included.
      filter.created = {
        from: q.from ? istDayRange(new Date(`${q.from}T12:00:00+05:30`)).start : undefined,
        to: q.to ? istDayRange(new Date(`${q.to}T12:00:00+05:30`)).end : undefined,
      };
    }
    if (q.q) filter.search = { text: q.q, customerIds: await this.customers.searchIds(q.q) };
    if (q.followup) {
      const { start, end } = istDayRange(this.now());
      filter.followUp = q.followup === 'today' ? { from: start, to: end } : { to: start };
    }
    const { items, total } = await this.repo.list(filter, q.page, q.limit);
    return { items: await this.presenter.list(items), total, page: q.page, limit: q.limit };
  }
}

export class GetLeadUseCase {
  constructor(
    private readonly repo: LeadRepositoryPort,
    private readonly presenter: LeadPresenter,
  ) {}
  async execute(actor: Actor, id: string): Promise<LeadDto> {
    return this.presenter.detail(await loadOrFail(this.repo, id, actor));
  }
}

export class UpdateLeadUseCase {
  constructor(
    private readonly repo: LeadRepositoryPort,
    private readonly members: MemberDirectory,
    private readonly presenter: LeadPresenter,
  ) {}

  async execute(actor: Actor, id: string, body: UpdateLeadBody): Promise<LeadDto> {
    const before = await loadOrFail(this.repo, id, actor);
    const patch: LeadPatch = {};
    if (body.destination !== undefined) patch.destination = body.destination;
    if (body.travel_date !== undefined) patch.travelDate = body.travel_date;
    if (body.nights !== undefined) patch.nights = body.nights;
    if (body.adults !== undefined) patch.adults = body.adults;
    if (body.children !== undefined) patch.children = body.children;
    if (body.budget_paise !== undefined) patch.budgetPaise = body.budget_paise;
    if (body.source !== undefined) patch.source = body.source;
    if (body.next_follow_up_at !== undefined) patch.nextFollowUpAt = body.next_follow_up_at ? new Date(body.next_follow_up_at) : null;

    const members = await this.members.byUserId();
    let note: { text: string; byName: string } | null = null;
    if (body.assigned_to !== undefined && body.assigned_to !== before.assignedTo) {
      if (body.assigned_to && !members.get(body.assigned_to)?.active) throw AppError.badRequest('That person is not on your team', 'INVALID_ASSIGNEE');
      patch.assignedTo = body.assigned_to;
      const to = body.assigned_to ? members.get(body.assigned_to)!.name : 'nobody';
      note = { text: `Assigned to ${to}`, byName: members.get(actor.userId)?.name ?? 'Team member' };
    }

    // A salesperson who hands their lead to someone else loses sight of it; that is expected.
    let updated = await this.repo.update(id, patch, scopeFor(actor));
    if (!updated) throw AppError.notFound('Lead not found');
    if (note) updated = (await this.repo.addNote(id, { kind: 'system', ...note })) ?? updated;
    return this.presenter.detail(updated);
  }
}

export class ChangeLeadStatusUseCase {
  constructor(
    private readonly repo: LeadRepositoryPort,
    private readonly members: MemberDirectory,
    private readonly presenter: LeadPresenter,
  ) {}

  async execute(actor: Actor, id: string, body: ChangeStatusBody): Promise<LeadDto> {
    const before = await loadOrFail(this.repo, id, actor);
    if (before.status === body.status && body.status !== 'lost') return this.presenter.detail(before);

    const lostReason = body.status === 'lost' ? (body.lost_reason ?? '') : '';
    const text =
      `Status: ${before.status} → ${body.status}` + (body.status === 'lost' && lostReason ? ` (${lostReason})` : '');
    const byName = (await this.members.byUserId()).get(actor.userId)?.name ?? 'Team member';

    const updated = await this.repo.changeStatus(
      id,
      {
        status: body.status,
        lostReason,
        // A finished lead has nothing left to follow up.
        clearFollowUp: !OPEN_STATUSES.includes(body.status),
        note: { kind: 'status', text, byName },
      },
      scopeFor(actor),
    );
    if (!updated) throw AppError.notFound('Lead not found');
    return this.presenter.detail(updated);
  }
}

export class AddLeadNoteUseCase {
  constructor(
    private readonly repo: LeadRepositoryPort,
    private readonly members: MemberDirectory,
    private readonly presenter: LeadPresenter,
  ) {}
  async execute(actor: Actor, id: string, text: string): Promise<LeadDto> {
    await loadOrFail(this.repo, id, actor);
    const byName = (await this.members.byUserId()).get(actor.userId)?.name ?? 'Team member';
    const updated = await this.repo.addNote(id, { kind: 'note', text, byName }, scopeFor(actor));
    if (!updated) throw AppError.notFound('Lead not found');
    return this.presenter.detail(updated);
  }
}

export class DeleteLeadUseCase {
  constructor(private readonly repo: LeadRepositoryPort) {}
  async execute(actor: Actor, id: string): Promise<void> {
    if (!(await this.repo.delete(id, scopeFor(actor)))) throw AppError.notFound('Lead not found');
  }
}

export class GetLeadSummaryUseCase {
  constructor(
    private readonly repo: LeadRepositoryPort,
    private readonly now: () => Date = () => new Date(),
  ) {}
  async execute(actor: Actor): Promise<LeadSummaryDto> {
    const scope = scopeFor(actor);
    const { start, end } = istDayRange(this.now());
    const [byStatus, today, overdue] = await Promise.all([
      this.repo.countByStatus(scope),
      this.repo.countFollowUps({ from: start, to: end }, scope),
      this.repo.countFollowUps({ to: start }, scope),
    ]);
    return { by_status: byStatus, follow_ups_today: today, follow_ups_overdue: overdue };
  }
}
