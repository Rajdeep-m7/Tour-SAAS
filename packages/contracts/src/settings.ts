import { z } from 'zod';
import { planKeySchema } from './plans';

const text = (max: number) => z.string().trim().max(max);
const optionalEmail = z.union([z.literal(''), z.string().trim().max(120).email('Enter a valid email')]);
const optionalUrl = (what: string) =>
  z.union([
    z.literal(''),
    z
      .string()
      .trim()
      .max(300)
      .refine((v) => /^https?:\/\/[^\s]+$/i.test(v), `${what} must start with http:// or https://`),
  ]);
const optionalColor = z.union([z.literal(''), z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #0F62AB')]);

/** What an agency can tell the app about itself. Empty string means "not set". */
export const agencyProfileShape = {
  name: text(80).min(2, 'Agency name is too short'),
  phone: text(20),
  email: optionalEmail,
  address: text(300),
  website: optionalUrl('Website'),

  brand_color: optionalColor,
  logo_url: optionalUrl('Logo link'),

  /** The agency chooses the label ("GST", "VAT", ...). Nothing is fixed. */
  tax_label: text(20),
  tax_id: text(40),

  bank_name: text(80),
  account_holder: text(80),
  account_number: text(30),
  ifsc: text(20),
  upi_id: text(60),

  terms: text(4000),
  inclusions: text(4000),
  exclusions: text(4000),
  cancellation_policy: text(4000),
};

export const agencyProfileSchema = z.object(agencyProfileShape);
export type AgencyProfileDto = z.infer<typeof agencyProfileSchema>;

/** Send only the fields that changed. */
export const updateAgencyProfileBodySchema = agencyProfileSchema.partial().strict();
export type UpdateAgencyProfileBody = z.infer<typeof updateAgencyProfileBodySchema>;

export const planInfoSchema = z.object({
  plan: z.object({
    key: planKeySchema,
    name: z.string(),
    price_per_month_paise: z.number().nullable(),
    limits: z.object({
      itineraries_per_month: z.number().nullable(),
      members: z.number().nullable(),
      shared_messages_per_month: z.number().nullable(),
    }),
    features: z.array(z.string()),
  }),
  status: z.enum(['active', 'suspended']),
  /** When paid days end. Null on Free. The platform admin sets it by hand for now. */
  ends_at: z.string().nullable(),
  /** True when paid days have run out: the agency is on Free limits again. */
  expired: z.boolean(),
  days_left: z.number().nullable(),
  usage: z.object({ members: z.number() }),
});
export type PlanInfoDto = z.infer<typeof planInfoSchema>;
