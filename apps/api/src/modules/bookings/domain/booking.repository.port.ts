import type { BookingStatus, InstalmentInput, PaymentMode } from '@toursaas/contracts';

export interface StoredPayment {
  id: string;
  amount_paise: number;
  paid_on: string;
  mode: PaymentMode;
  reference: string;
  note: string;
  recordedBy: string;
  createdAt: Date;
}

export interface StoredBooking {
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
  notes: string;
  cancel_reason: string | null;
  schedule: InstalmentInput[];
  payments: StoredPayment[];
  /** Earliest unpaid due date, kept up to date so "overdue" can be filtered in the database. */
  next_due_date: string | null;
  ownerId: string;
  createdBy: string;
  createdAt: Date;
}

export type NewBooking = Omit<StoredBooking, 'id' | 'payments' | 'createdAt' | 'paid_paise' | 'cancel_reason'>;

export interface BookingTotals {
  confirmed: number;
  completed: number;
  cancelled: number;
  booked_paise: number;
  collected_paise: number;
  collected_this_month_paise: number;
  overdue_count: number;
  overdue_paise: number;
}

export interface BookingFilter {
  q?: string;
  status?: BookingStatus;
  payment?: 'unpaid' | 'part_paid' | 'paid' | 'overdue';
  from?: string;
  to?: string;
  /** Limit to bookings of trips this person made (sales). */
  ownerId?: string;
  today: string;
  page: number;
  limit: number;
}

export interface BookingRepositoryPort {
  list(f: BookingFilter): Promise<{ items: StoredBooking[]; total: number }>;
  findById(id: string): Promise<StoredBooking | null>;
  /** Throws a duplicate-key error when the itinerary already has a booking. */
  create(b: NewBooking): Promise<StoredBooking>;
  /** Edits the fields given. Null when the booking is missing or already cancelled. */
  update(id: string, patch: Partial<Pick<StoredBooking, 'total_paise' | 'notes' | 'schedule' | 'next_due_date'>>): Promise<StoredBooking | null>;
  /** Adds a payment only if it still fits in the balance and the booking is not cancelled. Null otherwise. */
  addPayment(id: string, p: Omit<StoredPayment, 'id' | 'createdAt'>): Promise<StoredBooking | null>;
  /** Removes a payment (and takes it off the paid total). Null when it is not there or the booking is cancelled. */
  removePayment(id: string, paymentId: string): Promise<StoredBooking | null>;
  /** Open bookings with money still due on or before `date`, earliest first. */
  listDueBy(date: string, ownerId: string | undefined, limit: number): Promise<StoredBooking[]>;
  /** Money and counts across the agency's bookings (or one salesperson's). */
  summarize(ownerId: string | undefined, today: string, monthStart: string): Promise<BookingTotals>;
  /** Open bookings whose trip starts in [from, to], soonest first. */
  listStartingBetween(from: string, to: string, ownerId: string | undefined, limit: number): Promise<StoredBooking[]>;
  setNextDue(id: string, nextDue: string | null): Promise<void>;
  /** Moves a confirmed booking to a new status. Null when it was not confirmed. */
  transition(id: string, to: 'completed' | 'cancelled', reason?: string): Promise<StoredBooking | null>;
}
