import { MEAL_PLAN_LABEL, type ProposalDto, type ProposalHotel } from '@toursaas/contracts';
import type { CataloguePublicContract } from '@/modules/catalogue/catalogue.public';
import type { SettingsPublicContract } from '@/modules/settings/settings.public';
import type { StoredItinerary } from '../../domain/itinerary.repository.port';
import { toResponseDto, type ItineraryService } from './itineraryService';

const uniq = (xs: string[]) => [...new Set(xs)];
const addDays = (iso: string | null, n: number): string | null => {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Turns a stored itinerary into the page a traveller reads: names instead of ids, totals only. */
export class ProposalService {
  constructor(
    private readonly items: ItineraryService,
    private readonly catalogue: CataloguePublicContract,
    private readonly settings: SettingsPublicContract,
  ) {}

  async build(s: StoredItinerary, orgId: string): Promise<ProposalDto> {
    const [detail, agency, routes, activities, hotels, vehicles] = await Promise.all([
      this.items.detail(s),
      this.settings.getAgencyProfile(orgId),
      this.catalogue.getRoutes(uniq(s.days.flatMap((d) => d.route_ids))),
      this.catalogue.getActivities(uniq(s.days.flatMap((d) => d.activity_ids))),
      this.catalogue.getHotels(uniq(s.options.flatMap((o) => o.stays.map((x) => x.hotel_id)))),
      s.vehicle_id ? this.catalogue.getVehicles([s.vehicle_id]) : Promise.resolve([]),
    ]);
    const routeBy = new Map(routes.map((r) => [r.id, r]));
    const activityBy = new Map(activities.map((a) => [a.id, a]));
    const hotelBy = new Map(hotels.map((h) => [h.id, h]));

    const optionHotels = (stays: StoredItinerary['options'][number]['stays']): ProposalHotel[] => {
      const out: ProposalHotel[] = [];
      for (const st of [...stays].sort((a, b) => a.day - b.day)) {
        const h = hotelBy.get(st.hotel_id);
        const meal = MEAL_PLAN_LABEL[st.meal_plan];
        const last = out[out.length - 1];
        if (last && h && last.hotel_name === h.name && last.room_name === st.room_name && last.meal_plan === meal && last.first_night + last.nights === st.day) {
          last.nights += 1;
        } else {
          out.push({ hotel_name: h?.name ?? '(removed)', star: h?.star ?? 0, stay_point: h?.stay_point ?? '', room_name: st.room_name, meal_plan: meal, first_night: st.day, nights: 1 });
        }
      }
      return out;
    };

    return {
      code: s.code,
      title: s.title,
      status: s.status,
      customer_name: s.customer_name,
      destination_name: detail.destination_name,
      start_date: s.start_date,
      end_date: addDays(s.start_date, s.nights),
      nights: s.nights,
      adults: s.adults,
      children_with_bed: s.children_with_bed,
      children_no_bed: s.children_no_bed,
      rooms: s.rooms,
      vehicle: vehicles[0]?.name ?? null,
      notes: s.notes,
      gst_percent: s.gst_percent,
      response: toResponseDto(s.response),
      days: s.days.map((d, i) => ({
        day: i + 1,
        date: addDays(s.start_date, i),
        title: d.title,
        description: d.description,
        stay_point: d.stay_point,
        transfers: d.route_ids.flatMap((id) => {
          const r = routeBy.get(id);
          return r ? [`${r.from_point} to ${r.to_point}`] : [];
        }),
        activities: d.activity_ids.flatMap((id) => {
          const a = activityBy.get(id);
          return a ? [{ name: a.name, description: a.description }] : [];
        }),
      })),
      options: s.options.map((o, i) => {
        const q = detail.quote.options[i];
        return { name: o.name, total_paise: q?.total_paise ?? 0, per_person_paise: q?.per_person_paise ?? 0, hotels: optionHotels(o.stays) };
      }),
      agency: {
        name: agency.name, phone: agency.phone, email: agency.email, address: agency.address, website: agency.website,
        logo_url: agency.logo_url, brand_color: agency.brand_color,
        inclusions: agency.inclusions, exclusions: agency.exclusions, terms: agency.terms, cancellation_policy: agency.cancellation_policy,
      },
    };
  }
}
