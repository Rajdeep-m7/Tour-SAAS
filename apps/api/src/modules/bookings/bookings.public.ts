import type { AuthContext } from '@/shared/http/authenticate.middleware';
import type { BookingTotals } from './domain/booking.repository.port';

export interface DuePayment {
  id: string;
  code: string;
  customer_name: string;
  /** The date the next unpaid instalment was or is due. */
  due_date: string;
  due_paise: number;
  overdue: boolean;
}

export interface UpcomingBooking {
  id: string;
  code: string;
  title: string;
  customer_name: string;
  destination_name: string;
  start_date: string;
  days_to_go: number;
  balance_paise: number;
}

/** The only thing another module may import from `bookings/`. */
export interface BookingsPublicContract {
  /** Counts and money across the bookings this person may see, as of today (India time). */
  totals(actor: Pick<AuthContext, 'userId' | 'role'>): Promise<BookingTotals & { pending_paise: number }>;
  /** Confirmed trips starting in the next `days` days, soonest first. */
  listUpcoming(actor: Pick<AuthContext, 'userId' | 'role'>, days: number, limit: number): Promise<UpcomingBooking[]>;
  /** Payments due on or before `withinDays` from today (late ones included), for bookings this person may see. */
  listDuePayments(actor: Pick<AuthContext, 'userId' | 'role'>, withinDays: number, limit: number): Promise<DuePayment[]>;
}
