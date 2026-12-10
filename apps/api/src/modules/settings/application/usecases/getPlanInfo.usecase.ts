import { PLANS, applyLimitOverrides, type PlanInfoDto } from '@toursaas/contracts';
import type { IdentityPublicContract } from '@/modules/identity/identity.public';
import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import { AppError } from '@/shared/errors/AppError';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The plan the agency is on right now. Dates are checked on every call, so a paid plan whose
 * end date has passed reads as Free without waiting for any nightly job.
 */
export class GetPlanInfoUseCase {
  constructor(
    private readonly orgs: OrganizationsPublicContract,
    private readonly identity: IdentityPublicContract,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(orgId: string): Promise<PlanInfoDto> {
    const org = await this.orgs.getById(orgId);
    if (!org) throw AppError.notFound('Agency not found');

    const now = this.now();
    const expired = org.plan !== 'free' && org.planEndsAt !== null && org.planEndsAt.getTime() <= now.getTime();
    const plan = PLANS[expired ? 'free' : org.plan];
    const limits = applyLimitOverrides(plan.limits, org.limitOverrides);
    const daysLeft =
      org.planEndsAt && !expired ? Math.ceil((org.planEndsAt.getTime() - now.getTime()) / DAY_MS) : expired ? 0 : null;

    return {
      plan: {
        key: plan.key,
        name: plan.name,
        price_per_month_paise: plan.pricePerMonthPaise,
        limits: {
          itineraries_per_month: limits.itinerariesPerMonth,
          members: limits.members,
          shared_messages_per_month: limits.sharedMessagesPerMonth,
        },
        features: plan.features,
      },
      status: org.status,
      ends_at: org.planEndsAt ? org.planEndsAt.toISOString() : null,
      expired,
      days_left: daysLeft,
      usage: { members: (await this.identity.listMembers()).length },
    };
  }
}
