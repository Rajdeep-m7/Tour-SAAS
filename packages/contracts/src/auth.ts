import { z } from 'zod';
import { roleKeySchema } from './roles';

/** Mobile number as typed by a person: 10 digits, or with 91 / +91 / country code. */
export const phoneInputSchema = z.string().trim().min(10).max(20);

export const requestOtpBodySchema = z.object({ phone: phoneInputSchema });
export type RequestOtpBody = z.infer<typeof requestOtpBodySchema>;

export const verifyOtpBodySchema = z.object({
  phone: phoneInputSchema,
  code: z.string().regex(/^\d{6}$/, 'Code is 6 digits'),
});
export type VerifyOtpBody = z.infer<typeof verifyOtpBodySchema>;

export const registerBodySchema = z.object({
  ticket: z.string().min(10),
  agency_name: z.string().trim().min(2).max(80),
});
export type RegisterBody = z.infer<typeof registerBodySchema>;

export const selectOrgBodySchema = z.object({
  ticket: z.string().min(10),
  org_id: z.string().regex(/^[a-f\d]{24}$/i),
});
export type SelectOrgBody = z.infer<typeof selectOrgBodySchema>;

const orgSummarySchema = z.object({ id: z.string(), name: z.string() });

/** What POST /auth/otp/verify can answer. The session cookie is set only for "signed_in". */
export const verifyOtpResponseSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('signed_in') }),
  z.object({ status: z.literal('needs_signup'), ticket: z.string() }),
  z.object({
    status: z.literal('choose_org'),
    ticket: z.string(),
    orgs: z.array(orgSummarySchema),
  }),
]);
export type VerifyOtpResponse = z.infer<typeof verifyOtpResponseSchema>;

export const meResponseSchema = z.object({
  user: z.object({ id: z.string(), phone: z.string(), name: z.string().nullable() }),
  org: orgSummarySchema.extend({ plan: z.string() }),
  role: roleKeySchema,
});
export type MeResponse = z.infer<typeof meResponseSchema>;
