import { z } from 'zod';
import { phoneInputSchema } from './auth';
import type { RoleKey } from './roles';
import { PLAN_KEYS, type LimitOverride, type PlanKey } from './plans';
import type { Page } from './customers';

/** Platform admin: the people who run the product itself, not any one agency. */

export const AGENCY_STATUSES = ['active', 'suspended'] as const;
export type AgencyStatus = (typeof AGENCY_STATUSES)[number];

export const platformLoginBodySchema = z.object({
  phone: phoneInputSchema,
  password: z.string().min(1, 'Enter the password').max(200),
});
export type PlatformLoginBody = z.infer<typeof platformLoginBodySchema>;

const isoDay =z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2027-03-31');

export const AGENCY_SORTS = ['newest', 'name', 'ends_soon'] as const;
export type AgencySort = (typeof AGENCY_SORTS)[number];

export const listAgenciesQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  status: z.enum(AGENCY_STATUSES).optional(),
  plan: z.enum(PLAN_KEYS).optional(),
  /** Only paid agencies whose days end within this many days. */
  ending_in_days: z.coerce.number().int().min(1).max(365).optional(),
  sort: z.enum(AGENCY_SORTS).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListAgenciesQuery = z.infer<typeof listAgenciesQuerySchema>;

/** Free has no end date. A paid plan needs one, because paid days are given by hand. */
export const setPlanBodySchema = z
  .object({
    plan: z.enum(PLAN_KEYS),
    ends_at: isoDay.nullable().optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.plan !== 'free' && !v.ends_at) {
      ctx.addIssue({ code: 'custom', path: ['ends_at'], message: 'Choose the date the paid days end' });
    }
  });
export type SetPlanBody = z.infer<typeof setPlanBodySchema>;

export const suspendBodySchema = z.object({ reason: z.string().trim().min(3, 'Say why, so the log makes sense later').max(300) }).strict();
export type SuspendBody = z.infer<typeof suspendBodySchema>;

export const reactivateBodySchema = z.object({ note: z.string().trim().max(300).optional() }).strict();
export type ReactivateBody = z.infer<typeof reactivateBodySchema>;

export const renameAgencyBodySchema = z.object({ name: z.string().trim().min(2).max(80) }).strict();
export type RenameAgencyBody = z.infer<typeof renameAgencyBodySchema>;

/** A private note about an agency, for the platform team only. An empty note clears it. */
export const adminNoteBodySchema = z.object({ note: z.string().trim().max(1000) }).strict();
export type AdminNoteBody = z.infer<typeof adminNoteBodySchema>;

export const PAYMENT_METHODS = ['upi', 'bank', 'cash', 'card', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** A payment the agency made to us. Saving one gives the agency paid days. */
export const recordPaymentBodySchema = z
  .object({
    plan: z.enum(['individual', 'enterprise']),
    amount_paise: z.number().int().min(1, 'Enter the amount').max(100_000_000_00),
    paid_on: isoDay,
    method: z.enum(PAYMENT_METHODS),
    reference: z.string().trim().max(80).optional(),
    /** How many days this payment buys, added to whatever days are left. */
    extend_days: z.number().int().min(1, 'Enter how many days').max(1095),
  })
  .strict();
export type RecordPaymentBody = z.infer<typeof recordPaymentBodySchema>;

export const listPaymentsQuerySchema = z.object({
  org_id: z.string().trim().max(40).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;

const limitOverrideSchema = z.union([z.null(), z.literal('unlimited'), z.number().int().min(1).max(100_000)]);

/** Both limits are sent every time: `null` means "follow the plan". */
export const setLimitsBodySchema = z
  .object({ itineraries_per_month: limitOverrideSchema, members: limitOverrideSchema })
  .strict();
export type SetLimitsBody = z.infer<typeof setLimitsBodySchema>;

/** Hand the agency to someone else: a person already in it, or a mobile number. */
export const changeOwnerBodySchema = z
  .object({ user_id: z.string().trim().min(1).max(40).optional(), phone: phoneInputSchema.optional() })
  .strict()
  .refine((v) => (v.user_id ? 1 : 0) + (v.phone ? 1 : 0) === 1, { message: 'Choose a person or enter a mobile number' });
export type ChangeOwnerBody = z.infer<typeof changeOwnerBodySchema>;

export const listAuditQuerySchema = z.object({
  org_id: z.string().trim().max(40).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListAuditQuery = z.infer<typeof listAuditQuerySchema>;

export interface AgencyRowDto {
  id: string;
  name: string;
  code_prefix: string | null;
  /** The plan as saved. If paid days have run out, `plan_expired` is true and the agency is on Free limits. */
  plan: PlanKey;
  plan_ends_at: string | null;
  plan_expired: boolean;
  status: AgencyStatus;
  members: number;
  created_at: string;
  /** When anyone in the agency last signed in. Null if nobody ever has. */
  last_login_at: string | null;
}

export const AUDIT_ACTIONS = [
  'payment_recorded',
  'limits_changed',
  'owner_changed',
  'plan_changed',
  'suspended',
  'reactivated',
  'renamed',
  'note_updated',
  'member_disabled',
  'member_enabled',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export interface AuditEntryDto {
  id: string;
  action: AuditAction;
  /** The platform admin's mobile number. */
  by: string;
  org_id: string;
  org_name: string;
  /** Plain words, ready to show: "Free to Individual until 31 Mar 2027". */
  summary: string;
  note: string | null;
  at: string;
}

export interface AgencyMemberDto {
  user_id: string;
  name: string | null;
  phone: string | null;
  role: RoleKey;
  status: 'active' | 'invited' | 'disabled';
  last_login_at: string | null;
}

export interface PlatformPaymentDto {
  id: string;
  org_id: string;
  org_name: string;
  amount_paise: number;
  /** The day the money arrived, YYYY-MM-DD. */
  paid_on: string;
  method: PaymentMethod;
  reference: string | null;
  plan: PlanKey;
  extend_days: number;
  /** The day the paid days ended after this payment. */
  plan_ends_at: string;
  recorded_by: string;
  at: string;
}

export interface LimitsDto {
  /** What the agency actually gets now: plan limits with the overrides on top. Null is unlimited. */
  effective: { itineraries_per_month: number | null; members: number | null };
  /** What was set by hand. Null means "follow the plan". */
  overrides: { itineraries_per_month: LimitOverride; members: LimitOverride };
  /** What the plan itself gives. */
  plan_default: { itineraries_per_month: number | null; members: number | null };
}

export interface RevenueDto {
  paid_agencies: { active: number; lapsed: number };
  collected: { this_month_paise: number; last_month_paise: number; total_paise: number };
  /** The last six months, oldest first. `month` is YYYY-MM. */
  by_month: { month: string; paise: number }[];
  /** Paid days that end before the month is over, soonest first. */
  renewals_this_month: AgencyRowDto[];
  /** Paid days that already ran out, oldest first. */
  lapsed: AgencyRowDto[];
  recent_payments: PlatformPaymentDto[];
}

/** How much an agency really uses the product: a sign of whether it is worth keeping an eye on. */
export interface AgencyUsageDto {
  leads: number;
  itineraries: number;
  bookings: number;
  booked_paise: number;
  collected_paise: number;
}

export interface AgencyDetailDto extends AgencyRowDto {
  admin_note: string | null;
  member_list: AgencyMemberDto[];
  usage: AgencyUsageDto;
  limits: LimitsDto;
  payments: PlatformPaymentDto[];
  recent_audit: AuditEntryDto[];
}

export interface PlatformOverviewDto {
  agencies: { total: number; active: number; suspended: number };
  by_plan: Record<PlanKey, number>;
  new_last_7_days: number;
  new_last_30_days: number;
  /** Active people across every agency. */
  people: number;
  /** Paid agencies whose days end in the next 14 days, soonest first. */
  ending_soon: AgencyRowDto[];
  /** Paid agencies whose days already ran out, most recent first. */
  ran_out: AgencyRowDto[];
  recent_activity: AuditEntryDto[];
}

export interface PlatformMeDto {
  phone: string;
}

export type AgenciesPage = Page<AgencyRowDto>;
export type AuditPage = Page<AuditEntryDto>;
export type PaymentsPage = Page<PlatformPaymentDto>;
