import { type ItineraryDto, type ItineraryInput, type ItineraryListItemDto, type QuoteDto } from '@toursaas/contracts';
import type { CataloguePublicContract } from '@/modules/catalogue/catalogue.public';
import { AppError } from '@/shared/errors/AppError';
import type { StoredItinerary } from '../../domain/itinerary.repository.port';
import { calculateQuote, type PricingCatalogue } from '../../domain/pricing';

const INVALID = (what: string) => AppError.badRequest(`Choose ${what} from your own catalogue`, 'INVALID_REFERENCE');
export const toResponseDto = (r: StoredItinerary['response']) =>
  r ? { action: r.action, option_name: r.option_name, message: r.message, at: r.at.toISOString() } : null;
const uniq = (xs: string[]) => [...new Set(xs)];

type Refs = Pick<ItineraryInput, 'destination_id' | 'vehicle_id' | 'days' | 'options'>;

/** Loads catalogue records for a trip, checks they exist, and prices it. */
export class ItineraryService {
  constructor(private readonly catalogue: CataloguePublicContract) {}

  private async load(t: Refs) {
    const ids = {
      routes: uniq(t.days.flatMap((d) => d.route_ids)),
      activities: uniq(t.days.flatMap((d) => d.activity_ids)),
      hotels: uniq(t.options.flatMap((o) => o.stays.map((s) => s.hotel_id))),
    };
    const [dests, vehicles, routes, activities, hotels] = await Promise.all([
      this.catalogue.getDestinations([t.destination_id]),
      t.vehicle_id ? this.catalogue.getVehicles([t.vehicle_id]) : Promise.resolve([]),
      this.catalogue.getRoutes(ids.routes),
      this.catalogue.getActivities(ids.activities),
      this.catalogue.getHotels(ids.hotels),
    ]);
    return { ids, dest: dests[0] ?? null, vehicle: vehicles[0] ?? null, routes, activities, hotels };
  }

  /** Throws a 400 when the trip points at something that is not in this agency's catalogue. */
  async assertReferences(t: Refs): Promise<void> {
    const l = await this.load(t);
    if (!l.dest) throw INVALID('a destination');
    if (t.vehicle_id && !l.vehicle) throw INVALID('a vehicle');
    if (l.routes.length !== l.ids.routes.length) throw INVALID('routes');
    if (l.activities.length !== l.ids.activities.length) throw INVALID('activities');
    if (l.hotels.length !== l.ids.hotels.length) throw INVALID('hotels');
  }

  async quote(t: ItineraryInput): Promise<QuoteDto> {
    const l = await this.load(t);
    const cat: PricingCatalogue = {
      destination: l.dest,
      vehicle: l.vehicle,
      routes: new Map(l.routes.map((r) => [r.id, r])),
      activities: new Map(l.activities.map((a) => [a.id, a])),
      hotels: new Map(l.hotels.map((h) => [h.id, h])),
    };
    return calculateQuote(t, cat);
  }

  private static input(s: StoredItinerary): ItineraryInput {
    const input: Record<string, unknown> = { ...s };
    for (const k of ['id', 'code', 'status', 'createdBy', 'createdAt', 'updatedAt', 'share_token', 'shared_at', 'response']) delete input[k];
    return input as unknown as ItineraryInput;
  }

  async detail(s: StoredItinerary): Promise<ItineraryDto> {
    const input = ItineraryService.input(s);
    const [quote, dests] = await Promise.all([this.quote(input), this.catalogue.getDestinations([s.destination_id])]);
    return {
      ...input,
      id: s.id,
      code: s.code,
      status: s.status,
      destination_name: dests[0]?.name ?? '(removed)',
      share: s.share_token && s.shared_at ? { token: s.share_token, path: '/p/' + s.share_token, shared_at: s.shared_at.toISOString() } : null,
      response: toResponseDto(s.response),
      created_at: s.createdAt.toISOString(),
      updated_at: s.updatedAt.toISOString(),
      quote,
    };
  }

  async listItems(rows: StoredItinerary[]): Promise<ItineraryListItemDto[]> {
    const dests = await this.catalogue.getDestinations(uniq(rows.map((r) => r.destination_id)));
    const names = new Map(dests.map((d) => [d.id, d.name]));
    return Promise.all(
      rows.map(async (s) => {
        const quote = await this.quote(ItineraryService.input(s));
        const totals = quote.options.map((o) => o.total_paise).filter((n) => n > 0);
        return {
          id: s.id, code: s.code, title: s.title, customer_name: s.customer_name, customer_phone: s.customer_phone,
          destination_name: names.get(s.destination_id) ?? '(removed)', start_date: s.start_date, nights: s.nights,
          adults: s.adults, status: s.status, created_at: s.createdAt.toISOString(),
          from_paise: totals.length ? Math.min(...totals) : null,
        };
      }),
    );
  }
}
