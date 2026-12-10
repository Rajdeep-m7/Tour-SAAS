import type { HotelDto, ItineraryInput, OptionQuote, QuoteDto, QuoteLine, RouteDto, ActivityDto, DestinationDto, VehicleDto } from '@toursaas/contracts';

/** Everything the calculator needs, already loaded. Records missing from these maps are treated as removed. */
export interface PricingCatalogue {
  destination: Pick<DestinationDto, 'peak_seasons' | 'peak_markup_percent'> | null;
  vehicle: Pick<VehicleDto, 'name'> | null;
  routes: Map<string, Pick<RouteDto, 'from_point' | 'to_point' | 'prices'>>;
  activities: Map<string, Pick<ActivityDto, 'name' | 'price_per_person_paise'>>;
  hotels: Map<string, Pick<HotelDto, 'name' | 'room_types'>>;
}

type Trip = Pick<
  ItineraryInput,
  | 'start_date' | 'adults' | 'children_with_bed' | 'children_no_bed' | 'rooms' | 'vehicle_id' | 'vehicle_count'
  | 'days' | 'options' | 'pricing_mode' | 'markup_percent' | 'discount_paise' | 'gst_percent'
>;

const pct = (amount: number, percent: number) => Math.round((amount * percent) / 100);
const mmdd = (d: Date) => `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;

/** True when month-day `md` is inside from..to, either end included. A range like 12-20..01-05 crosses the new year. */
export const inSeason = (md: string, from: string, to: string): boolean => (from <= to ? md >= from && md <= to : md >= from || md <= to);

/** The calendar date of a trip day (day 1 is the start date), or null if there is no start date. */
export const dayDate = (start: string | null, day: number): Date | null => {
  if (!start) return null;
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + day - 1);
  return d;
};

/**
 * Prices a trip. Pure: no database, no clock. The server is the only place prices are worked out,
 * so a quote shown to a customer is always the one the agency saw.
 */
export function calculateQuote(trip: Trip, cat: PricingCatalogue): QuoteDto {
  const travellers = trip.adults + trip.children_with_bed + trip.children_no_bed;
  const extraAdults = Math.max(0, trip.adults - 2 * trip.rooms);

  /** 1 + markup when the night/day falls in a peak season (or pricing is forced). */
  const peakFactor = (day: number): number => {
    const markup = cat.destination?.peak_markup_percent ?? 0;
    if (trip.pricing_mode === 'normal') return 1;
    if (trip.pricing_mode === 'peak') return 1 + markup / 100;
    const date = dayDate(trip.start_date, day);
    if (!date) return 1;
    const md = mmdd(date);
    return (cat.destination?.peak_seasons ?? []).some((s) => inSeason(md, s.from, s.to)) ? 1 + markup / 100 : 1;
  };

  const transport_lines: QuoteLine[] = [];
  const activity_lines: QuoteLine[] = [];
  const common: string[] = [];
  trip.days.forEach((d, i) => {
    const day = i + 1;
    for (const rid of d.route_ids) {
      const route = cat.routes.get(rid);
      if (!route) {
        common.push(`Day ${day}: a route was removed from your catalogue`);
        continue;
      }
      const label = `Day ${day}: ${route.from_point} → ${route.to_point}`;
      const price = trip.vehicle_id ? route.prices.find((p) => p.vehicle_id === trip.vehicle_id) : undefined;
      if (!price) {
        common.push(trip.vehicle_id ? `${label} is not priced for ${cat.vehicle?.name ?? 'this vehicle'}` : `${label}: choose a vehicle to price it`);
        transport_lines.push({ label, amount_paise: 0 });
        continue;
      }
      transport_lines.push({ label: `${label} (${cat.vehicle?.name ?? 'vehicle'} × ${trip.vehicle_count})`, amount_paise: Math.round(price.price_paise * trip.vehicle_count * peakFactor(day)) });
    }
    for (const aid of d.activity_ids) {
      const a = cat.activities.get(aid);
      if (!a) {
        common.push(`Day ${day}: an activity was removed from your catalogue`);
        continue;
      }
      activity_lines.push({ label: `Day ${day}: ${a.name} × ${travellers}`, amount_paise: a.price_per_person_paise * travellers });
    }
  });
  const transport = transport_lines.reduce((s, l) => s + l.amount_paise, 0);
  const activities = activity_lines.reduce((s, l) => s + l.amount_paise, 0);

  const options = trip.options.length ? trip.options : [{ name: 'Land package (no hotels)', stays: [], markup_percent: null }];
  const quotes: OptionQuote[] = options.map((o) => {
    const warnings = [...common];
    const hotel_lines: QuoteLine[] = [];
    const chosen = new Set(o.stays.map((s) => s.day));
    if (trip.options.length) {
      trip.days.forEach((d, i) => {
        if (d.stay_point && !chosen.has(i + 1)) warnings.push(`Day ${i + 1}: no hotel chosen for ${d.stay_point}`);
      });
    }
    for (const s of [...o.stays].sort((a, b) => a.day - b.day)) {
      const hotel = cat.hotels.get(s.hotel_id);
      const room = hotel?.room_types.find((r) => r.name === s.room_name);
      if (!hotel || !room) {
        warnings.push(`Day ${s.day}: the chosen hotel or room is no longer in your catalogue`);
        continue;
      }
      const rate = room[`${s.meal_plan}_paise` as const];
      if (rate === null || rate === undefined) {
        warnings.push(`Day ${s.day}: ${hotel.name} ${room.name} has no price for this meal plan`);
        continue;
      }
      const night = rate * trip.rooms + room.extra_adult_paise * extraAdults + room.child_with_bed_paise * trip.children_with_bed + room.child_no_bed_paise * trip.children_no_bed;
      hotel_lines.push({ label: `Night ${s.day}: ${hotel.name}, ${room.name} (${s.meal_plan.toUpperCase()})`, amount_paise: Math.round(night * peakFactor(s.day)) });
    }
    const hotel = hotel_lines.reduce((s, l) => s + l.amount_paise, 0);
    const base = hotel + transport + activities;
    const markup_percent = o.markup_percent ?? trip.markup_percent;
    const markup = pct(base, markup_percent);
    const discount = Math.min(trip.discount_paise, base + markup);
    const taxable = base + markup - discount;
    const gst = pct(taxable, trip.gst_percent);
    const total = taxable + gst;
    return {
      name: o.name,
      hotel_paise: hotel,
      transport_paise: transport,
      activities_paise: activities,
      base_paise: base,
      markup_percent,
      markup_paise: markup,
      discount_paise: discount,
      taxable_paise: taxable,
      gst_paise: gst,
      total_paise: total,
      per_person_paise: Math.round(total / travellers),
      hotel_lines,
      warnings,
    };
  });
  return { transport_lines, activity_lines, options: quotes };
}
