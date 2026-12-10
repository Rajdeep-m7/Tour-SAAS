import type { ItineraryInput, ItineraryStatus, ProposalAction } from '@toursaas/contracts';

export interface StoredResponse {
  action: ProposalAction;
  option_name: string | null;
  message: string;
  at: Date;
}

export interface StoredItinerary extends ItineraryInput {
  share_token: string | null;
  shared_at: Date | null;
  response: StoredResponse | null;
  id: string;
  code: string;
  status: ItineraryStatus;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ItineraryFilter {
  q?: string;
  status?: ItineraryStatus;
  /** Limit to itineraries made by this person (sales see only their own). */
  createdBy?: string;
  page: number;
  limit: number;
}

export interface ItineraryRepositoryPort {
  list(f: ItineraryFilter): Promise<{ items: StoredItinerary[]; total: number }>;
  findById(id: string): Promise<StoredItinerary | null>;
  create(input: ItineraryInput & { code: string; createdBy: string }): Promise<StoredItinerary>;
  update(id: string, patch: Partial<ItineraryInput>): Promise<StoredItinerary | null>;
  delete(id: string): Promise<boolean>;
  /** Marks it shared (first call creates the link, later calls keep it). Reopens it after a change request. */
  markShared(id: string, token: string, now: Date): Promise<StoredItinerary | null>;
  /** Public lookup by link, across agencies. Also says which agency owns it. */
  findByShareToken(token: string): Promise<{ itinerary: StoredItinerary; orgId: string } | null>;
  /** Records the customer's answer only while the itinerary is still open (shared or changes_requested). */
  recordResponse(id: string, status: ItineraryStatus, response: StoredResponse): Promise<StoredItinerary | null>;
  /** Itineraries the customer answered since `since`, newest first. */
  listAnsweredSince(since: Date, createdBy: string | undefined, limit: number): Promise<StoredItinerary[]>;
  /** How many itineraries are in each status. */
  countByStatus(createdBy?: string): Promise<Record<string, number>>;
  /** Itineraries made since `since` (for the monthly plan limit). */
  countSince(since: Date): Promise<number>;
}
