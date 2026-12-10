import { z } from 'zod';
import { phoneInputSchema } from './auth';

export const LEAD_STATUSES = ['new', 'contacted', 'quoted', 'negotiating', 'won', 'lost'] as const;
export const leadStatusSchema = z.enum(LEAD_STATUSES);
export type LeadStatus = z.infer<typeof leadStatusSchema>;
/** Still being worked on. */
export const OPEN_STATUSES: readonly LeadStatus[] = ['new', 'contacted', 'quoted', 'negotiating'];

export const LEAD_SOURCES = ['manual', 'phone', 'walk_in', 'referral', 'website', 'whatsapp', 'facebook'] as const;
export const leadSourceSchema = z.enum(LEAD_SOURCES);
export type LeadSource = z.infer<typeof leadSourceSchema>;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2027-03-10');
const isoDateTime = z.string().datetime({ offset: true });

const customerRef = z.object({ id: z.string(), name: z.string(), phone: z.string() });
const assignee = z.object({ user_id: z.string(), name: z.string() });

export const leadNoteSchema = z.object({
  id: z.string(),
  kind: z.enum(['note', 'status', 'system']),
  text: z.string(),
  by_name: z.string(),
  at: z.string(),
});
export type LeadNoteDto = z.infer<typeof leadNoteSchema>;

export const leadListItemSchema = z.object({
  id: z.string(),
  code: z.string(),
  customer: customerRef,
  destination: z.string(),
  travel_date: z.string().nullable(),
  nights: z.number().nullable(),
  adults: z.number(),
  children: z.number(),
  budget_paise: z.number().nullable(),
  source: leadSourceSchema,
  status: leadStatusSchema,
  lost_reason: z.string(),
  assigned_to: assignee.nullable(),
  next_follow_up_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type LeadListItemDto = z.infer<typeof leadListItemSchema>;

export const leadSchema = leadListItemSchema.extend({ notes: z.array(leadNoteSchema) });
export type LeadDto = z.infer<typeof leadSchema>;

const tripFields = {
  destination: z.string().trim().min(2, 'Enter where they want to go').max(100),
  travel_date: isoDate.nullable(),
  nights: z.number().int().min(1).max(60).nullable(),
  adults: z.number().int().min(1).max(50),
  children: z.number().int().min(0).max(50),
  budget_paise: z.number().int().min(0).max(100_000_000_00).nullable(),
  source: leadSourceSchema,
};

export const createLeadBodySchema = z
  .object({
    /** An existing customer, or details for one. A phone number already on file is reused. */
    customer_id: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    customer: z
      .object({
        name: z.string().trim().min(2, 'Enter the name').max(80),
        phone: phoneInputSchema,
        email: z.string().trim().max(120).email().optional().or(z.literal('')),
      })
      .optional(),
    destination: tripFields.destination,
    travel_date: tripFields.travel_date.default(null),
    nights: tripFields.nights.default(null),
    adults: tripFields.adults.default(2),
    children: tripFields.children.default(0),
    budget_paise: tripFields.budget_paise.default(null),
    source: tripFields.source.default('manual'),
    assigned_to: z.string().regex(/^[a-f\d]{24}$/i).nullable().default(null),
    next_follow_up_at: isoDateTime.nullable().default(null),
    note: z.string().trim().max(2000).default(''),
  })
  .strict()
  .refine((b) => Boolean(b.customer_id) !== Boolean(b.customer), {
    message: 'Give either an existing customer or new customer details',
    path: ['customer'],
  });
export type CreateLeadBody = z.infer<typeof createLeadBodySchema>;

export const updateLeadBodySchema = z
  .object({
    ...tripFields,
    assigned_to: z.string().regex(/^[a-f\d]{24}$/i).nullable(),
    next_follow_up_at: isoDateTime.nullable(),
  })
  .partial()
  .strict();
export type UpdateLeadBody = z.infer<typeof updateLeadBodySchema>;

export const changeStatusBodySchema = z
  .object({ status: leadStatusSchema, lost_reason: z.string().trim().max(200).optional() })
  .refine((b) => b.status !== 'lost' || (b.lost_reason && b.lost_reason.length >= 2), {
    message: 'Tell us why the lead was lost',
    path: ['lost_reason'],
  });
export type ChangeStatusBody = z.infer<typeof changeStatusBodySchema>;

export const addNoteBodySchema = z.object({ text: z.string().trim().min(1, 'Write a note').max(2000) });
export type AddNoteBody = z.infer<typeof addNoteBodySchema>;

export const leadListQuerySchema = z.object({
  /** A status, or "open" for everything still being worked on. */
  status: z.union([leadStatusSchema, z.literal('open')]).optional(),
  /** A user id, "me", or "none" for unassigned. */
  assigned: z.string().optional(),
  customer_id: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  followup: z.enum(['today', 'overdue']).optional(),
  source: leadSourceSchema.optional(),
  /** Enquiries received from this day (inclusive), India time. */
  from: isoDate.optional(),
  /** ...to this day (inclusive). */
  to: isoDate.optional(),
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).refine((v) => !v.from || !v.to || v.from <= v.to, { message: 'The from date must be before the to date', path: ['from'] });
export type LeadListQuery = z.infer<typeof leadListQuerySchema>;

export const leadSummarySchema = z.object({
  /** A count for every status, zero included. */
  by_status: z.object({
    new: z.number(),
    contacted: z.number(),
    quoted: z.number(),
    negotiating: z.number(),
    won: z.number(),
    lost: z.number(),
  }),
  follow_ups_today: z.number(),
  follow_ups_overdue: z.number(),
});
export type LeadSummaryDto = z.infer<typeof leadSummarySchema>;
