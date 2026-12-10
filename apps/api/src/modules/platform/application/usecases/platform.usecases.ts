import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  PLANS,
  applyLimitOverrides,
  type AdminNoteBody,
  type AgenciesPage,
  type AgencyDetailDto,
  type AgencyMemberDto,
  type AgencyRowDto,
  type AuditEntryDto,
  type AuditPage,
  type LimitsDto,
  type ListAgenciesQuery,
  type ListAuditQuery,
  type ListPaymentsQuery,
  type PlatformPaymentDto,
  type PaymentsPage,
  type PlatformOverviewDto,
  type ReactivateBody,
  type RecordPaymentBody,
  type RenameAgencyBody,
  type RevenueDto,
  type SetLimitsBody,
  type SetPlanBody,
  type SuspendBody,
} from '@toursaas/contracts';
import { AppError } from '@/shared/errors/AppError';
import { withTenant } from '@/shared/tenant/context';
import type { AgencyUsageReader } from '../services/usageReader';
import type { IdentityPublicContract } from '@/modules/identity/identity.public';
import type { OrganizationsPublicContract, OrganizationSummary } from '@/modules/organizations/organizations.public';
import type { AuditEntry, AuditLogPort, PlatformTokenPort } from '../../domain/audit';
import type { PaymentLogPort, PaymentRecord } from '../../domain/payments';
import {
  addDays,
  endOfDayIst,
  endOfMonthIst,
  istDay,
  limitsChangeSummary,
  monthBefore,
  planChangeSummary,
  rupeesText,
  showDay,
} from '../services/wording';

const entryDto = (e: AuditEntry): AuditEntryDto => ({
  id: e.id,
  action: e.action,
  by: e.by,
  org_id: e.orgId,
  org_name: e.orgName,
  summary: e.summary,
  note: e.note,
  at: e.at.toISOString(),
});

const rowDto = (o: OrganizationSummary, members: number, lastLogin: Date | null, now: Date): AgencyRowDto => ({
  id: o.id,
  name: o.name,
  code_prefix: o.codePrefix,
  plan: o.plan,
  plan_ends_at: o.planEndsAt ? o.planEndsAt.toISOString() : null,
  plan_expired: o.plan !== 'free' && o.planEndsAt !== null && o.planEndsAt.getTime() <= now.getTime(),
  status: o.status,
  members,
  created_at: o.createdAt.toISOString(),
  last_login_at: lastLogin ? lastLogin.toISOString() : null,
});

/** Rows for the list screens: the member counts and last sign-ins are fetched together for all of them. */
export async function rowsFor(identity: IdentityPublicContract, items: OrganizationSummary[], now: Date): Promise<AgencyRowDto[]> {
  const ids = items.map((o) => o.id);
  const [counts, logins] = await Promise.all([identity.countMembers(ids), identity.lastLogins(ids)]);
  return items.map((o) => rowDto(o, counts[o.id] ?? 0, logins[o.id] ?? null, now));
}

const paymentDto = (p: PaymentRecord): PlatformPaymentDto => ({
  id: p.id,
  org_id: p.orgId,
  org_name: p.orgName,
  amount_paise: p.amountPaise,
  paid_on: p.paidOn,
  method: p.method,
  reference: p.reference,
  plan: p.plan,
  extend_days: p.extendDays,
  plan_ends_at: p.planEndsAt.toISOString(),
  recorded_by: p.recordedBy,
  at: p.at.toISOString(),
});

const limitsDto = (o: OrganizationSummary, now: Date): LimitsDto => {
  const expired = o.plan !== 'free' && o.planEndsAt !== null && o.planEndsAt.getTime() <= now.getTime();
  const base = PLANS[expired ? 'free' : o.plan].limits;
  const eff = applyLimitOverrides(base, o.limitOverrides);
  return {
    effective: { itineraries_per_month: eff.itinerariesPerMonth, members: eff.members },
    overrides: { itineraries_per_month: o.limitOverrides.itinerariesPerMonth, members: o.limitOverrides.members },
    plan_default: { itineraries_per_month: base.itinerariesPerMonth, members: base.members },
  };
};

export const MAX_LOGIN_FAILURES = 5;
export const LOGIN_LOCK_MS = 15 * 60 * 1000;
/** Wrong tries are counted in this many buckets, however many numbers are tried. */
const LOGIN_BUCKETS = 16_384;

const digest = (s: string) => createHash('sha256').update(s).digest();

/**
 * Signing in as a platform admin with a mobile number and a password. Only numbers on the
 * allow-list get in, and every refusal looks the same, so the answers never say which part was
 * wrong. After a few wrong tries a number is locked for a while, whether or not it is an admin.
 */
export class PlatformLoginUseCases {
  private readonly passwordDigest: Buffer | null;
  /**
   * Wrong tries are counted per bucket, and the bucket is chosen by a keyed hash of the number. Every
   * number is treated exactly alike (admin or not), nothing is ever evicted, and a lock ends only when
   * its time is up. So flooding the endpoint with other numbers can neither lift an admin's lock nor
   * show which numbers are admins, and memory stays bounded. The key is random per process, so nobody
   * can pick numbers that land in an admin's bucket. Two numbers sharing a bucket share a lock.
   */
  private readonly failures = new Map<number, { count: number; firstAt: number }>();
  private readonly bucketKey = randomBytes(32);
  private bucketOf(phone: string): number {
    return createHmac('sha256', this.bucketKey).update(phone).digest().readUInt32BE(0) % LOGIN_BUCKETS;
  }

  constructor(
    private readonly admins: ReadonlySet<string>,
    password: string,
    private readonly tokens: PlatformTokenPort,
    private readonly now: () => number = () => Date.now(),
  ) {
    // With no password set, nobody can sign in.
    this.passwordDigest = password ? digest(password) : null;
  }

  /** Returns a session token for an admin number with the right password. */
  async login(phone: string, password: string): Promise<string> {
    const t = this.now();
    const bucket = this.bucketOf(phone);
    const f = this.failures.get(bucket);
    if (f && t - f.firstAt >= LOGIN_LOCK_MS) this.failures.delete(bucket);
    else if (f && f.count >= MAX_LOGIN_FAILURES) {
      throw AppError.tooManyRequests('Too many wrong tries. Try again in a few minutes.', 'LOGIN_LOCKED');
    }

    // Compare digests of equal length in constant time, so timing reveals nothing about the password.
    const ok = this.admins.has(phone) && this.passwordDigest !== null && timingSafeEqual(digest(password), this.passwordDigest);
    if (!ok) {
      const cur = this.failures.get(bucket);
      this.failures.set(bucket, { count: (cur?.count ?? 0) + 1, firstAt: cur?.firstAt ?? t });
      throw AppError.unauthorized('That number or password is not right', 'INVALID_CREDENTIALS');
    }
    this.failures.delete(bucket);
    return this.tokens.sign(phone);
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

export class ListAgenciesUseCase {
  constructor(
    private readonly orgs: OrganizationsPublicContract,
    private readonly identity: IdentityPublicContract,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(q: ListAgenciesQuery): Promise<AgenciesPage> {
    const now = this.now();
    const ending = q.ending_in_days !== undefined;
    const { items, total } = await this.orgs.list(
      {
        q: q.q,
        status: q.status,
        plan: q.plan,
        // "Ending soon" and "soonest first" only make sense for paid plans that have an end date.
        paid: ending || q.sort === 'ends_soon' ? true : undefined,
        endsAfter: ending ? now : undefined,
        endsBefore: ending ? new Date(now.getTime() + q.ending_in_days! * DAY_MS) : undefined,
        sort: q.sort,
      },
      q.page,
      q.limit,
    );
    return { items: await rowsFor(this.identity, items, now), total, page: q.page, limit: q.limit };
  }

  /** Every agency matching the filters, for a spreadsheet. Capped so one click cannot read the whole database. */
  async all(q: ListAgenciesQuery): Promise<AgencyRowDto[]> {
    const out: AgencyRowDto[] = [];
    for (let page = 1; out.length < EXPORT_CAP; page++) {
      const res = await this.execute({ ...q, page, limit: 100 });
      out.push(...res.items);
      if (res.items.length < 100) break;
    }
    return out.slice(0, EXPORT_CAP);
  }
}

const EXPORT_CAP = 5000;

export class GetAgencyUseCase {
  constructor(
    private readonly orgs: OrganizationsPublicContract,
    private readonly identity: IdentityPublicContract,
    private readonly audit: AuditLogPort,
    private readonly usage: AgencyUsageReader,
    private readonly payments: PaymentLogPort,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(id: string): Promise<AgencyDetailDto> {
    const org = await this.orgs.getById(id);
    if (!org) throw AppError.notFound('Agency not found');
    const [people, recent, usage, paid] = await Promise.all([
      withTenant(id, () => this.identity.listMembers()),
      this.audit.list({ orgId: id }, 1, 10),
      this.usage.read(id),
      this.payments.list({ orgId: id }, 1, 10),
    ]);
    const logins = await this.identity.memberLastLogins(people.map((m) => m.user_id));
    const member_list: AgencyMemberDto[] = people.map((m) => ({
      user_id: m.user_id,
      name: m.name,
      phone: m.phone,
      role: m.role,
      status: m.status,
      last_login_at: logins[m.user_id] ? logins[m.user_id]!.toISOString() : null,
    }));
    const active = people.filter((m) => m.status === 'active');
    const latest = active.map((m) => logins[m.user_id]).filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    const now = this.now();
    return {
      ...rowDto(org, active.length, latest, now),
      admin_note: org.adminNote,
      member_list,
      usage,
      limits: limitsDto(org, now),
      payments: paid.items.map(paymentDto),
      recent_audit: recent.items.map(entryDto),
    };
  }
}

/** The picture the platform team sees first: how many agencies, who needs a nudge, what changed lately. */
export class GetOverviewUseCase {
  constructor(
    private readonly orgs: OrganizationsPublicContract,
    private readonly identity: IdentityPublicContract,
    private readonly audit: AuditLogPort,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(): Promise<PlatformOverviewDto> {
    const now = this.now();
    const [counts, week, month, people, soon, ran, recent] = await Promise.all([
      this.orgs.counts(),
      this.orgs.countCreatedSince(new Date(now.getTime() - 7 * DAY_MS)),
      this.orgs.countCreatedSince(new Date(now.getTime() - 30 * DAY_MS)),
      this.identity.totalMembers(),
      this.orgs.list({ paid: true, endsAfter: now, endsBefore: new Date(now.getTime() + 14 * DAY_MS), sort: 'ends_soon' }, 1, 8),
      this.orgs.list({ paid: true, endsBefore: now, sort: 'ends_soon' }, 1, 8),
      this.audit.list({}, 1, 8),
    ]);
    const shown = await rowsFor(this.identity, [...soon.items, ...ran.items], now);
    return {
      agencies: { total: counts.total, active: counts.byStatus.active, suspended: counts.byStatus.suspended },
      by_plan: counts.byPlan,
      new_last_7_days: week,
      new_last_30_days: month,
      people,
      ending_soon: shown.slice(0, soon.items.length),
      ran_out: shown.slice(soon.items.length),
      recent_activity: recent.items.map(entryDto),
    };
  }
}

/**
 * Money in, days out: records what an agency paid and gives it the paid days that bought. The days
 * are added to whatever is left on the same plan, so paying early never loses days.
 */
export class RecordPaymentUseCase {
  constructor(
    private readonly orgs: OrganizationsPublicContract,
    private readonly payments: PaymentLogPort,
    private readonly audit: AuditLogPort,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(adminPhone: string, id: string, body: RecordPaymentBody): Promise<void> {
    const org = await this.orgs.getById(id);
    if (!org) throw AppError.notFound('Agency not found');
    const now = this.now();
    const today = istDay(now);
    if (!endOfDayIst(body.paid_on)) throw AppError.badRequest('That date does not exist', 'VALIDATION');
    if (body.paid_on > today) throw AppError.badRequest('The payment date cannot be in the future', 'VALIDATION');

    // Days left on the same plan carry over. A different plan, a lapsed plan or Free starts from today.
    const stillPaid = org.plan === body.plan && org.planEndsAt !== null && org.planEndsAt.getTime() > now.getTime();
    const startDay = stillPaid ? istDay(org.planEndsAt!) : today;
    const endsAt = endOfDayIst(addDays(startDay, body.extend_days))!;

    await this.payments.add({
      orgId: id,
      orgName: org.name,
      amountPaise: body.amount_paise,
      paidOn: body.paid_on,
      method: body.method,
      reference: body.reference ? body.reference : null,
      plan: body.plan,
      extendDays: body.extend_days,
      planEndsAt: endsAt,
      recordedBy: adminPhone,
    });
    await this.orgs.setPlan(id, body.plan, endsAt);
    await this.audit.add({
      action: 'payment_recorded',
      by: adminPhone,
      orgId: id,
      orgName: org.name,
      summary: `Received ${rupeesText(body.amount_paise)} by ${body.method.toUpperCase()}. ${PLANS[body.plan].name} until ${showDay(endsAt)} (+${body.extend_days} days)`,
      note: body.reference ? `Ref ${body.reference}` : null,
    });
  }
}

export class ListPaymentsUseCase {
  constructor(private readonly payments: PaymentLogPort) {}

  async execute(q: ListPaymentsQuery): Promise<PaymentsPage> {
    const { items, total } = await this.payments.list({ orgId: q.org_id }, q.page, q.limit);
    return { items: items.map(paymentDto), total, page: q.page, limit: q.limit };
  }

  async all(orgId?: string): Promise<PlatformPaymentDto[]> {
    const out: PaymentRecord[] = [];
    for (let page = 1; out.length < EXPORT_CAP; page++) {
      const res = await this.payments.list({ orgId }, page, 100);
      out.push(...res.items);
      if (res.items.length < 100) break;
    }
    return out.slice(0, EXPORT_CAP).map(paymentDto);
  }
}

/** Money and renewals: what came in, what is due this month, and who let their days run out. */
export class GetRevenueUseCase {
  constructor(
    private readonly orgs: OrganizationsPublicContract,
    private readonly identity: IdentityPublicContract,
    private readonly payments: PaymentLogPort,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(): Promise<RevenueDto> {
    const now = this.now();
    const today = istDay(now);
    const months = [5, 4, 3, 2, 1, 0].map((n) => monthBefore(today, n));
    const [active, lapsed, renewals, lapsedList, sums, total, recent] = await Promise.all([
      this.orgs.list({ paid: true, endsAfter: now }, 1, 1),
      this.orgs.list({ paid: true, endsBefore: now }, 1, 1),
      this.orgs.list({ paid: true, endsAfter: now, endsBefore: endOfMonthIst(today), sort: 'ends_soon' }, 1, 50),
      this.orgs.list({ paid: true, endsBefore: now, sort: 'ends_soon' }, 1, 20),
      this.payments.sumByMonth(months),
      this.payments.totalPaise(),
      this.payments.list({}, 1, 8),
    ]);
    const rows = await rowsFor(this.identity, [...renewals.items, ...lapsedList.items], now);
    return {
      paid_agencies: { active: active.total, lapsed: lapsed.total },
      collected: { this_month_paise: sums[months[5]!] ?? 0, last_month_paise: sums[months[4]!] ?? 0, total_paise: total },
      by_month: months.map((month) => ({ month, paise: sums[month] ?? 0 })),
      renewals_this_month: rows.slice(0, renewals.items.length),
      lapsed: rows.slice(renewals.items.length),
      recent_payments: recent.items.map(paymentDto),
    };
  }
}

export class SetLimitsUseCase {
  constructor(
    private readonly orgs: OrganizationsPublicContract,
    private readonly audit: AuditLogPort,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(adminPhone: string, id: string, body: SetLimitsBody): Promise<void> {
    const org = await this.orgs.getById(id);
    if (!org) throw AppError.notFound('Agency not found');
    const next = { itinerariesPerMonth: body.itineraries_per_month, members: body.members };
    const summary = limitsChangeSummary(org.limitOverrides, next, limitsDtoPlan(org, this.now()));
    if (!summary) return;
    await this.orgs.setLimitOverrides(id, next);
    await this.audit.add({ action: 'limits_changed', by: adminPhone, orgId: id, orgName: org.name, summary, note: null });
  }
}

const limitsDtoPlan = (o: OrganizationSummary, now: Date) => {
  const expired = o.plan !== 'free' && o.planEndsAt !== null && o.planEndsAt.getTime() <= now.getTime();
  return PLANS[expired ? 'free' : o.plan].limits;
};

export class ChangeOwnerUseCase {
  constructor(
    private readonly orgs: OrganizationsPublicContract,
    private readonly identity: IdentityPublicContract,
    private readonly audit: AuditLogPort,
  ) {}

  async execute(adminPhone: string, id: string, target: { userId: string } | { phone: string }): Promise<void> {
    const org = await this.orgs.getById(id);
    if (!org) throw AppError.notFound('Agency not found');
    const change = await this.identity.changeOwner(id, target);
    const who = (p: { name: string | null; phone: string }) => [p.name, p.phone].filter(Boolean).join(' · ');
    const from = change.demoted.length ? change.demoted.map(who).join(', ') : 'no owner';
    await this.audit.add({
      action: 'owner_changed',
      by: adminPhone,
      orgId: id,
      orgName: org.name,
      summary: `Owner changed from ${from} to ${who(change.newOwner)}`,
      note: null,
    });
  }
}

export class RenameAgencyUseCase {
  constructor(private readonly orgs: OrganizationsPublicContract, private readonly audit: AuditLogPort) {}

  async execute(adminPhone: string, id: string, body: RenameAgencyBody): Promise<void> {
    const org = await this.orgs.getById(id);
    if (!org) throw AppError.notFound('Agency not found');
    if (org.name === body.name) return;
    // Only the name changes: its number prefix (HE-IT-00001) stays, so old numbers keep making sense.
    await this.orgs.rename(id, body.name);
    await this.audit.add({ action: 'renamed', by: adminPhone, orgId: id, orgName: body.name, summary: `Renamed from “${org.name}” to “${body.name}”`, note: null });
  }
}

export class SetAdminNoteUseCase {
  constructor(private readonly orgs: OrganizationsPublicContract, private readonly audit: AuditLogPort) {}

  async execute(adminPhone: string, id: string, body: AdminNoteBody): Promise<void> {
    const org = await this.orgs.getById(id);
    if (!org) throw AppError.notFound('Agency not found');
    const note = body.note === '' ? null : body.note;
    if (note === org.adminNote) return;
    await this.orgs.setAdminNote(id, note);
    // The log says a note changed, not what it said: notes are private, the log is read by more people.
    await this.audit.add({ action: 'note_updated', by: adminPhone, orgId: id, orgName: org.name, summary: note ? 'Admin note updated' : 'Admin note cleared', note: null });
  }
}

/** Switches one person off or on inside an agency. Off takes effect on their next request. */
export class SetMemberStatusUseCase {
  constructor(
    private readonly orgs: OrganizationsPublicContract,
    private readonly identity: IdentityPublicContract,
    private readonly audit: AuditLogPort,
  ) {}

  async execute(adminPhone: string, orgId: string, userId: string, to: 'active' | 'disabled'): Promise<void> {
    const org = await this.orgs.getById(orgId);
    if (!org) throw AppError.notFound('Agency not found');
    const people = await withTenant(orgId, () => this.identity.listMembers());
    const person = people.find((m) => m.user_id === userId);
    if (!person) throw AppError.notFound('That person is not in this agency');
    if (to === 'disabled' && person.status === 'disabled') throw AppError.conflict('Already switched off', 'ALREADY_DISABLED');
    if (to === 'active' && person.status === 'active') throw AppError.conflict('Already active', 'ALREADY_ACTIVE');

    await this.identity.setMemberStatus(orgId, userId, to);
    const who = [person.name, person.phone].filter(Boolean).join(' · ') || 'a member';
    await this.audit.add({
      action: to === 'disabled' ? 'member_disabled' : 'member_enabled',
      by: adminPhone,
      orgId,
      orgName: org.name,
      summary: `${to === 'disabled' ? 'Switched off' : 'Switched on'} ${who} (${person.role})`,
      note: null,
    });
  }
}

/** Gives an agency a plan and the day its paid days end. Done by hand until payments exist. */
export class SetPlanUseCase {
  constructor(
    private readonly orgs: OrganizationsPublicContract,
    private readonly audit: AuditLogPort,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(adminPhone: string, id: string, body: SetPlanBody): Promise<void> {
    const org = await this.orgs.getById(id);
    if (!org) throw AppError.notFound('Agency not found');

    // Free never ends. A paid plan ends at the close of the chosen day, India time.
    let endsAt: Date | null = null;
    if (body.plan !== 'free') {
      endsAt = endOfDayIst(body.ends_at ?? '');
      if (!endsAt) throw AppError.badRequest('That date does not exist', 'VALIDATION');
      if (endsAt.getTime() <= this.now().getTime()) {
        throw AppError.badRequest('The end date must be in the future', 'VALIDATION');
      }
    }

    await this.orgs.setPlan(id, body.plan, endsAt);
    await this.audit.add({
      action: 'plan_changed',
      by: adminPhone,
      orgId: id,
      orgName: org.name,
      summary: planChangeSummary({ plan: org.plan, endsAt: org.planEndsAt }, { plan: body.plan, endsAt }),
      note: null,
    });
  }
}

export class SuspendAgencyUseCase {
  constructor(private readonly orgs: OrganizationsPublicContract, private readonly audit: AuditLogPort) {}

  async execute(adminPhone: string, id: string, body: SuspendBody): Promise<void> {
    const org = await this.orgs.getById(id);
    if (!org) throw AppError.notFound('Agency not found');
    if (org.status === 'suspended') throw AppError.conflict('This agency is already suspended', 'ALREADY_SUSPENDED');
    await this.orgs.setStatus(id, 'suspended');
    await this.audit.add({ action: 'suspended', by: adminPhone, orgId: id, orgName: org.name, summary: 'Suspended', note: body.reason });
  }
}

export class ReactivateAgencyUseCase {
  constructor(private readonly orgs: OrganizationsPublicContract, private readonly audit: AuditLogPort) {}

  async execute(adminPhone: string, id: string, body: ReactivateBody): Promise<void> {
    const org = await this.orgs.getById(id);
    if (!org) throw AppError.notFound('Agency not found');
    if (org.status === 'active') throw AppError.conflict('This agency is not suspended', 'NOT_SUSPENDED');
    await this.orgs.setStatus(id, 'active');
    await this.audit.add({ action: 'reactivated', by: adminPhone, orgId: id, orgName: org.name, summary: 'Reactivated', note: body.note ?? null });
  }
}

export class ListAuditUseCase {
  constructor(private readonly audit: AuditLogPort) {}

  async execute(q: ListAuditQuery): Promise<AuditPage> {
    const { items, total } = await this.audit.list({ orgId: q.org_id }, q.page, q.limit);
    return { items: items.map(entryDto), total, page: q.page, limit: q.limit };
  }
}
