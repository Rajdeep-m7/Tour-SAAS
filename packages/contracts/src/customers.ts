import { z } from 'zod';
import { phoneInputSchema } from './auth';

const optionalEmail = z.union([z.literal(''), z.string().trim().max(120).email('Enter a valid email')]);

export const customerSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Always the canonical form, e.g. +919876543210. */
  phone: z.string(),
  email: z.string(),
  city: z.string(),
  notes: z.string(),
  created_at: z.string(),
});
export type CustomerDto = z.infer<typeof customerSchema>;

export const createCustomerBodySchema = z.object({
  name: z.string().trim().min(2, 'Enter the name').max(80),
  phone: phoneInputSchema,
  email: optionalEmail.default(''),
  city: z.string().trim().max(60).default(''),
  notes: z.string().trim().max(2000).default(''),
});
export type CreateCustomerBody = z.infer<typeof createCustomerBodySchema>;

/** Send only what changed. The phone number is the customer's identity and cannot be changed. */
export const updateCustomerBodySchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: optionalEmail,
    city: z.string().trim().max(60),
    notes: z.string().trim().max(2000),
  })
  .partial()
  .strict();
export type UpdateCustomerBody = z.infer<typeof updateCustomerBodySchema>;

export const listQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}
