import type { ItineraryStatus } from './itineraries';
import type { LeadSummaryDto } from './leads';

export interface DashboardBookings {
  confirmed: number;
  completed: number;
  cancelled: number;
  /** Total value of bookings that are not cancelled. */
  booked_paise: number;
  collected_paise: number;
  pending_paise: number;
  /** Payments received so far this calendar month (India time). */
  collected_this_month_paise: number;
  overdue_count: number;
  overdue_paise: number;
}
export interface UpcomingTour {
  id: string;
  code: string;
  title: string;
  customer_name: string;
  destination_name: string;
  start_date: string;
  days_to_go: number;
  balance_paise: number;
}
/** Each block is null when this person's role may not see that part of the business. */
export interface DashboardDto {
  leads: LeadSummaryDto | null;
  itineraries: { total: number; by_status: Record<ItineraryStatus, number> } | null;
  bookings: DashboardBookings | null;
  upcoming_tours: UpcomingTour[] | null;
}
