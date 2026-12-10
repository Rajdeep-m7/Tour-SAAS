import type { ItineraryStatus } from '@toursaas/contracts';
import type { AuthContext } from '@/shared/http/authenticate.middleware';

/** What a booking needs to know about an approved trip. A copy, so later edits do not change it. */
export interface TripForBooking {
  id: string;
  code: string;
  title: string;
  status: ItineraryStatus;
  customer_name: string;
  customer_phone: string;
  destination_name: string;
  start_date: string | null;
  end_date: string | null;
  nights: number;
  adults: number;
  children: number;
  /** The stay option the customer approved. */
  option_name: string | null;
  /** Price of that option, in paise. 0 when the trip has no priced option. */
  total_paise: number;
  /** Who made the itinerary. Sales see only bookings of their own trips. */
  owner_id: string;
}

/** A customer's answer on a shared itinerary, for the notification bell. */
export interface ItineraryAnswer {
  id: string;
  code: string;
  customer_name: string;
  action: 'approved' | 'changes_requested';
  option_name: string | null;
  message: string;
  at: Date;
}

/** The only thing another module may import from `itineraries/`. */
export interface ItinerariesPublicContract {
  /** The trip this person may see, as a booking would copy it, or null. */
  /** How many itineraries are in each status, for the ones this person may see. */
  countByStatus(actor: Pick<AuthContext, 'userId' | 'role'>): Promise<Record<ItineraryStatus, number>>;
  /** Customer answers since `since` on itineraries this person may see. */
  listAnswers(actor: Pick<AuthContext, 'userId' | 'role'>, since: Date, limit: number): Promise<ItineraryAnswer[]>;
  getTripForBooking(actor: Pick<AuthContext, 'userId' | 'role' | 'orgId'>, id: string): Promise<TripForBooking | null>;
}
