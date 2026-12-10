import { randomBytes } from 'node:crypto';
import type { ProposalDto, ItineraryDto, ItineraryInput, ItineraryListItemDto, ItineraryStatus, Page, ProposalResponseInput, QuoteDto, ShareDto } from '@toursaas/contracts';
import { PLANS, SHARE_TOKEN_PATTERN, applyLimitOverrides } from '@toursaas/contracts';
import { withTenant } from '@/shared/tenant/context';
import type { LeadsPublicContract } from '@/modules/leads/leads.public';
import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import type { AuthContext } from '@/shared/http/authenticate.middleware';
import { AppError } from '@/shared/errors/AppError';
import { isDuplicateKey } from '@/shared/db/mongoErrors';
import { nextCode } from '@/shared/tenant/sequence';
import type { ItineraryRepositoryPort, StoredItinerary } from '../../domain/itinerary.repository.port';
import type { ItineraryService } from '../services/itineraryService';
import type { ProposalService } from '../services/proposalService';

type Actor = Pick<AuthContext, 'userId' | 'role' | 'orgId'>;

/** Sales only work with itineraries they made themselves. Everyone else sees the agency's. */
const scopeFor = (a: Actor): string | undefined => (a.role === 'sales' ? a.userId : undefined);

const loadOrFail = async (repo: ItineraryRepositoryPort, id: string, actor: Actor): Promise<StoredItinerary> => {
  const found = await repo.findById(id);
  const mine = scopeFor(actor);
  if (!found || (mine && found.createdBy !== mine)) throw AppError.notFound('Itinerary not found');
  return found;
};

/** Start of this calendar month in India (IST, UTC+5:30), as an instant. */
export const istMonthStart = (now: Date): Date => {
  const ist = new Date(now.getTime() + 330 * 60_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 330 * 60_000);
};

export class CreateItineraryUseCase {
  constructor(
    private readonly repo: ItineraryRepositoryPort,
    private readonly svc: ItineraryService,
    private readonly orgs: OrganizationsPublicContract,
    private readonly leads: LeadsPublicContract,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(actor: Actor, input: ItineraryInput): Promise<ItineraryDto> {
    await this.svc.assertReferences(input);
    if (input.lead_id && !(await this.leads.findVisible(actor, input.lead_id))) throw AppError.badRequest('That lead was not found', 'INVALID_REFERENCE');

    const org = await this.orgs.getById(actor.orgId);
    if (!org) throw AppError.notFound('Agency not found');
    const now = this.now();
    const expired = org.plan !== 'free' && org.planEndsAt !== null && org.planEndsAt.getTime() <= now.getTime();
    const plan = PLANS[expired ? 'free' : org.plan];
    const limit = applyLimitOverrides(plan.limits, org.limitOverrides).itinerariesPerMonth;
    if (limit !== null && (await this.repo.countSince(istMonthStart(now))) >= limit) {
      throw AppError.forbidden(`Your ${plan.name} plan allows ${limit} itineraries a month. Upgrade your plan to make more.`, 'PLAN_LIMIT');
    }

    for (let attempt = 0; ; attempt++) {
      try {
        const code = await nextCode('itinerary', `${await this.orgs.getCodePrefix(actor.orgId)}-IT`);
        return await this.svc.detail(await this.repo.create({ ...input, code, createdBy: actor.userId }));
      } catch (err) {
        if (isDuplicateKey(err) && attempt < 3) continue;
        throw err;
      }
    }
  }
}

export class ListItinerariesUseCase {
  constructor(private readonly repo: ItineraryRepositoryPort, private readonly svc: ItineraryService) {}
  async execute(actor: Actor, q: { q?: string; status?: ItineraryStatus; page: number; limit: number }): Promise<Page<ItineraryListItemDto>> {
    const { items, total } = await this.repo.list({ ...q, createdBy: scopeFor(actor) });
    return { items: await this.svc.listItems(items), total, page: q.page, limit: q.limit };
  }
}

export class GetItineraryUseCase {
  constructor(private readonly repo: ItineraryRepositoryPort, private readonly svc: ItineraryService) {}
  async execute(actor: Actor, id: string): Promise<ItineraryDto> {
    return this.svc.detail(await loadOrFail(this.repo, id, actor));
  }
}

export class PreviewItineraryUseCase {
  constructor(private readonly repo: ItineraryRepositoryPort, private readonly proposal: ProposalService) {}
  async execute(actor: Actor, id: string): Promise<ProposalDto> {
    return this.proposal.build(await loadOrFail(this.repo, id, actor), actor.orgId);
  }
}

export class UpdateItineraryUseCase {
  constructor(private readonly repo: ItineraryRepositoryPort, private readonly svc: ItineraryService, private readonly leads: LeadsPublicContract) {}
  async execute(actor: Actor, id: string, patch: Partial<ItineraryInput>): Promise<ItineraryDto> {
    const before = await loadOrFail(this.repo, id, actor);
    if (before.status === 'approved') throw AppError.conflict('An approved itinerary cannot be changed', 'LOCKED');
    const merged = { ...before, ...patch };
    // Days and options must still agree with each other after a partial edit.
    if (merged.options.some((o) => o.stays.some((s) => s.day > merged.days.length))) {
      throw AppError.badRequest('A hotel night refers to a day that is not in the itinerary', 'VALIDATION');
    }
    await this.svc.assertReferences(merged);
    if (patch.lead_id && !(await this.leads.findVisible(actor, patch.lead_id))) throw AppError.badRequest('That lead was not found', 'INVALID_REFERENCE');
    const updated = await this.repo.update(id, patch);
    if (!updated) throw AppError.notFound('Itinerary not found');
    return this.svc.detail(updated);
  }
}

export class DeleteItineraryUseCase {
  constructor(private readonly repo: ItineraryRepositoryPort) {}
  async execute(actor: Actor, id: string): Promise<void> {
    await loadOrFail(this.repo, id, actor);
    await this.repo.delete(id);
  }
}

/** Prices a draft without saving it, for the live total in the builder. */
export class PriceItineraryUseCase {
  constructor(private readonly svc: ItineraryService) {}
  async execute(input: ItineraryInput): Promise<QuoteDto> {
    await this.svc.assertReferences(input);
    return this.svc.quote(input);
  }
}

/** Creates (or reuses) the customer link and marks the itinerary as shared. */
export class ShareItineraryUseCase {
  constructor(private readonly repo: ItineraryRepositoryPort, private readonly now: () => Date = () => new Date()) {}
  async execute(actor: Actor, id: string): Promise<ShareDto> {
    const found = await loadOrFail(this.repo, id, actor);
    const token = found.share_token ?? randomBytes(24).toString('base64url');
    const s = await this.repo.markShared(id, token, this.now());
    if (!s?.share_token || !s.shared_at) throw AppError.notFound('Itinerary not found');
    return { token: s.share_token, path: `/p/${s.share_token}`, shared_at: s.shared_at.toISOString(), status: s.status };
  }
}

/** Customer side. No login: the link itself is the secret, and it only reaches one itinerary. */
export class SharedProposalUseCases {
  constructor(private readonly repo: ItineraryRepositoryPort, private readonly proposal: ProposalService, private readonly now: () => Date = () => new Date()) {}

  private async open(token: string) {
    if (!SHARE_TOKEN_PATTERN.test(token)) throw AppError.notFound('This link is not valid');
    const found = await this.repo.findByShareToken(token);
    if (!found) throw AppError.notFound('This link is not valid');
    return found;
  }

  async get(token: string): Promise<ProposalDto> {
    const { itinerary, orgId } = await this.open(token);
    return withTenant(orgId, () => this.proposal.build(itinerary, orgId));
  }

  async respond(token: string, input: ProposalResponseInput): Promise<ProposalDto> {
    const { itinerary, orgId } = await this.open(token);
    if (itinerary.status === 'approved') throw AppError.conflict('This proposal has already been approved', 'LOCKED');
    if (input.action === 'approved' && itinerary.options.length > 0) {
      if (!input.option_name || !itinerary.options.some((o) => o.name === input.option_name)) {
        throw AppError.badRequest('Choose one of the stay options to approve', 'VALIDATION');
      }
    }
    const status: ItineraryStatus = input.action;
    const option = input.action === 'approved' ? input.option_name : null;
    const updated = await withTenant(orgId, () =>
      this.repo.recordResponse(itinerary.id, status, { action: input.action, option_name: option, message: input.message, at: this.now() }),
    );
    if (!updated) throw AppError.conflict('This proposal can no longer be answered', 'LOCKED');
    return withTenant(orgId, () => this.proposal.build(updated, orgId));
  }
}
