import { describe, expect, it } from 'vitest';
import { calculateQuote, dayDate, inSeason, type PricingCatalogue } from '@/modules/itineraries/domain/pricing';

const H = '5'.repeat(24), R1 = '1'.repeat(24), R2 = '2'.repeat(24), V = '3'.repeat(24), A1 = '4'.repeat(24);
const room = { name: 'Deluxe', max_occupancy: 3, ep_paise: 300000, cp_paise: 400000, map_paise: null, ap_paise: null, extra_adult_paise: 100000, child_with_bed_paise: 80000, child_no_bed_paise: 40000 };

const cat = (over: Partial<PricingCatalogue> = {}): PricingCatalogue => ({
  destination: { peak_seasons: [{ from: '04-15', to: '06-15' }, { from: '12-20', to: '01-05' }], peak_markup_percent: 20 },
  vehicle: { name: 'Sedan' },
  routes: new Map([
    [R1, { from_point: 'NJP', to_point: 'Gangtok', prices: [{ vehicle_id: V, vehicle_name: 'Sedan', price_paise: 350000 }] }],
    [R2, { from_point: 'Gangtok', to_point: 'Pelling', prices: [] }],
  ]),
  activities: new Map([[A1, { name: 'Yak safari', price_per_person_paise: 80000 }]]),
  hotels: new Map([[H, { name: 'Hotel Heights', room_types: [room] }]]),
  ...over,
});

const trip = (over = {}) => ({
  start_date: '2027-01-20', adults: 2, children_with_bed: 0, children_no_bed: 0, rooms: 1, vehicle_id: V, vehicle_count: 1,
  days: [
    { title: '', description: '', stay_point: 'Gangtok', route_ids: [R1], activity_ids: [] },
    { title: '', description: '', stay_point: 'Gangtok', route_ids: [], activity_ids: [A1] },
    { title: '', description: '', stay_point: '', route_ids: [], activity_ids: [] },
  ],
  options: [{ name: '3 star', markup_percent: null, stays: [{ day: 1, hotel_id: H, room_name: 'Deluxe', meal_plan: 'cp' as const }, { day: 2, hotel_id: H, room_name: 'Deluxe', meal_plan: 'cp' as const }] }],
  pricing_mode: 'auto' as const, markup_percent: 10, discount_paise: 0, gst_percent: 5,
  ...over,
});

describe('season dates', () => {
  it('handles ranges inside a year and across the new year', () => {
    expect(inSeason('05-01', '04-15', '06-15')).toBe(true);
    expect(inSeason('04-14', '04-15', '06-15')).toBe(false);
    expect(inSeason('06-15', '04-15', '06-15')).toBe(true);
    expect(inSeason('12-31', '12-20', '01-05')).toBe(true);
    expect(inSeason('01-05', '12-20', '01-05')).toBe(true);
    expect(inSeason('01-06', '12-20', '01-05')).toBe(false);
  });
  it('works out the date of each trip day', () => {
    expect(dayDate('2027-01-30', 1)?.toISOString().slice(0, 10)).toBe('2027-01-30');
    expect(dayDate('2027-01-30', 4)?.toISOString().slice(0, 10)).toBe('2027-02-02');
    expect(dayDate(null, 2)).toBeNull();
  });
});

describe('calculateQuote', () => {
  it('adds hotel nights, transport and activities, then markup and GST', () => {
    const q = calculateQuote(trip(), cat());
    const o = q.options[0]!;
    expect(o.hotel_paise).toBe(800000); // 2 nights x 4000
    expect(o.transport_paise).toBe(350000);
    expect(o.activities_paise).toBe(160000); // 800 x 2 people
    expect(o.base_paise).toBe(1310000);
    expect(o.markup_paise).toBe(131000); // 10%
    expect(o.taxable_paise).toBe(1441000);
    expect(o.gst_paise).toBe(72050); // 5%
    expect(o.total_paise).toBe(1513050);
    expect(o.per_person_paise).toBe(756525);
    expect(o.warnings).toEqual([]);
  });

  it('charges extra adults and children by rooms', () => {
    // 4 adults in 1 room = 2 extra; plus a child with bed and one without.
    const o = calculateQuote(trip({ adults: 4, children_with_bed: 1, children_no_bed: 1, days: trip().days.map((d) => ({ ...d, route_ids: [], activity_ids: [] })) }), cat()).options[0]!;
    const night = 400000 + 2 * 100000 + 80000 + 40000;
    expect(o.hotel_paise).toBe(2 * night);
  });

  it('two rooms for four adults means no extra adult charge', () => {
    const o = calculateQuote(trip({ adults: 4, rooms: 2 }), cat()).options[0]!;
    expect(o.hotel_paise).toBe(2 * 2 * 400000);
  });

  it('raises prices only on peak nights when pricing is automatic', () => {
    // Day 1 is 20 Jan (normal); start 30 Dec makes day 1 and 2 peak.
    const peak = calculateQuote(trip({ start_date: '2026-12-30' }), cat()).options[0]!;
    expect(peak.hotel_paise).toBe(800000 * 1.2);
    expect(peak.transport_paise).toBe(350000 * 1.2);
    expect(peak.activities_paise).toBe(160000); // activities never get the peak increase
    // Starting 4 Jan: day 1 (4 Jan) peak, day 2 (5 Jan) peak, so use 5 Jan for mixed: day1 peak, day2 not.
    const mixed = calculateQuote(trip({ start_date: '2027-01-05' }), cat()).options[0]!;
    expect(mixed.hotel_paise).toBe(400000 * 1.2 + 400000);
  });

  it('can force peak or normal prices, and ignores season with no start date', () => {
    expect(calculateQuote(trip({ pricing_mode: 'peak' }), cat()).options[0]!.hotel_paise).toBe(960000);
    expect(calculateQuote(trip({ pricing_mode: 'normal', start_date: '2026-12-30' }), cat()).options[0]!.hotel_paise).toBe(800000);
    expect(calculateQuote(trip({ start_date: null }), cat()).options[0]!.hotel_paise).toBe(800000);
  });

  it('uses an option markup when set, and caps the discount at the price', () => {
    const t = trip({ options: [{ ...trip().options[0]!, markup_percent: 0 }], discount_paise: 99_999_999 });
    const o = calculateQuote(t, cat()).options[0]!;
    expect(o.markup_paise).toBe(0);
    expect(o.discount_paise).toBe(o.base_paise);
    expect(o.total_paise).toBe(0);
  });

  it('warns instead of guessing: unpriced route, no vehicle, missing hotel night, missing meal plan, removed records', () => {
    const t = trip({
      days: [
        { title: '', description: '', stay_point: 'Gangtok', route_ids: [R2, '9'.repeat(24)], activity_ids: ['8'.repeat(24)] },
        { title: '', description: '', stay_point: 'Pelling', route_ids: [], activity_ids: [] },
      ],
      options: [{ name: 'A', markup_percent: null, stays: [{ day: 1, hotel_id: H, room_name: 'Deluxe', meal_plan: 'map' as const }, { day: 2, hotel_id: 'a'.repeat(24), room_name: 'x', meal_plan: 'cp' as const }] }],
    });
    const w = calculateQuote(t, cat()).options[0]!.warnings.join(' | ');
    expect(w).toContain('Gangtok → Pelling is not priced for Sedan');
    expect(w).toContain('route was removed');
    expect(w).toContain('activity was removed');
    expect(w).toContain('has no price for this meal plan');
    expect(w).toContain('no longer in your catalogue');
    const noVehicle = calculateQuote(trip({ vehicle_id: null }), cat()).options[0]!;
    expect(noVehicle.warnings.join()).toContain('choose a vehicle');
    expect(noVehicle.transport_paise).toBe(0);
    const missingNight = calculateQuote(trip({ options: [{ name: 'A', markup_percent: null, stays: [] }] }), cat()).options[0]!;
    expect(missingNight.warnings.join()).toContain('Day 1: no hotel chosen for Gangtok');
  });

  it('with no hotel options, quotes one land package', () => {
    const q = calculateQuote(trip({ options: [] }), cat());
    expect(q.options).toHaveLength(1);
    expect(q.options[0]!.name).toContain('Land package');
    expect(q.options[0]!.hotel_paise).toBe(0);
    expect(q.options[0]!.warnings).toEqual([]);
  });

  it('scales transport by vehicle count', () => {
    expect(calculateQuote(trip({ vehicle_count: 2 }), cat()).options[0]!.transport_paise).toBe(700000);
  });

  it('multiple options are priced independently', () => {
    const t = trip({ options: [trip().options[0]!, { name: 'Cheaper', markup_percent: null, stays: [{ day: 1, hotel_id: H, room_name: 'Deluxe', meal_plan: 'ep' as const }, { day: 2, hotel_id: H, room_name: 'Deluxe', meal_plan: 'ep' as const }] }] });
    const [a, b] = calculateQuote(t, cat()).options;
    expect(a!.hotel_paise).toBe(800000);
    expect(b!.hotel_paise).toBe(600000);
    expect(b!.total_paise).toBeLessThan(a!.total_paise);
  });
});
