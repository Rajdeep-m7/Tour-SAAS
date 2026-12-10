import { z } from 'zod';

const id24 = z.string().regex(/^[a-f\d]{24}$/i);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2027-03-10');
const paise = z.number().int().min(0).max(100_000_000_00);

export const BOOKING_STATUSES = ['confirmed', 'completed', 'cancelled'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export const PAYMENT_STATUSES = ['unpaid', 'part_paid', 'paid'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
/** The payment screen filter: the three payment states plus "overdue" (an instalment is late). */
export const PAYMENT_FILTERS = [...PAYMENT_STATUSES, 'overdue'] as const;
export const PAYMENT_MODES = ['cash', 'upi', 'bank_transfer', 'card', 'cheque', 'other'] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];
export const PAYMENT_MODE_LABEL: Record<PaymentMode, string> = {
  cash: 'Cash', upi: 'UPI', bank_transfer: 'Bank transfer', card: 'Card', cheque: 'Cheque', other: 'Other',
};

export const createBookingSchema = z.object({ itinerary_id: id24 });
export type CreateBookingInput = z.infer<typeof createBookingSchema>;

/** One instalment the customer should pay. Instalments add up to the booking total. */
export const instalmentSchema = z.object({
  label: z.string().trim().min(1, 'Name this payment').max(40),
  due_date: isoDate.nullable().default(null),
  amount_paise: paise.min(1, 'Enter an amount'),
});
export type InstalmentInput = z.infer<typeof instalmentSchema>;

export const updateBookingSchema = z
  .object({
    total_paise: paise.min(1),
    notes: z.string().trim().max(2000),
    schedule: z.array(instalmentSchema).max(12),
  })
  .partial()
  .strict();
export type UpdateBookingInput = z.infer<typeof updateBookingSchema>;

export const recordPaymentSchema = z.object({
  amount_paise: paise.min(1, 'Enter an amount'),
  paid_on: isoDate,
  mode: z.enum(PAYMENT_MODES),
  reference: z.string().trim().max(60).default(''),
  note: z.string().trim().max(300).default(''),
});
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;

export const cancelBookingSchema = z.object({ reason: z.string().trim().min(2, 'Give a reason').max(300) });

export const listBookingsQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  status: z.enum(BOOKING_STATUSES).optional(),
  payment: z.enum(PAYMENT_FILTERS).optional(),
  /** Travel start date range (inclusive). */
  from: isoDate.optional(),
  to: isoDate.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export interface PaymentDto {
  id: string;
  amount_paise: number;
  paid_on: string;
  mode: PaymentMode;
  reference: string;
  note: string;
  recorded_by_name: string | null;
  created_at: string;
}
export interface InstalmentDto extends InstalmentInput {
  /** How much of this instalment is covered by payments so far (payments fill instalments in order). */
  paid_paise: number;
  overdue: boolean;
}
export interface BookingDto {
  id: string;
  code: string;
  status: BookingStatus;
  itinerary_id: string;
  itinerary_code: string;
  title: string;
  customer_name: string;
  customer_phone: string;
  destination_name: string;
  start_date: string | null;
  end_date: string | null;
  nights: number;
  adults: number;
  children: number;
  option_name: string | null;
  total_paise: number;
  paid_paise: number;
  balance_paise: number;
  payment_status: PaymentStatus;
  overdue: boolean;
  next_due_date: string | null;
  next_due_paise: number;
  notes: string;
  cancel_reason: string | null;
  schedule: InstalmentDto[];
  payments: PaymentDto[];
  created_at: string;
}
export type BookingListItemDto = Pick<
  BookingDto,
  'id' | 'code' | 'status' | 'itinerary_id' | 'title' | 'customer_name' | 'customer_phone' | 'destination_name' | 'start_date' | 'total_paise' | 'paid_paise' | 'balance_paise' | 'payment_status' | 'overdue' | 'next_due_date' | 'created_at'
>;
