import { z } from 'zod';

const id24 = z.string().regex(/^[a-f\d]{24}$/i);
const optUrl = z.union([
  z.literal(''),
  z
    .string()
    .trim()
    .max(300)
    .refine((v) => /^https?:\/\/[^\s]+$/i.test(v), 'Link must start with http:// or https://'),
]);
const paise = z.number().int().min(0).max(100_000_000_00);
const MMDD = z.string().regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'Use month-day like 12-20');
const shortList = (maxItems: number, maxLen: number) => z.array(z.string().trim().min(1).max(maxLen)).max(maxItems);

export const VEHICLE_KINDS = ['hatchback', 'sedan', 'suv', 'tempo', 'bus', 'other'] as const;

export const listCatalogueQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  active: z.enum(['true', 'false']).optional(),
  destination_id: id24.optional(),
  /** Kind-specific filters; a kind ignores the ones that do not apply to it. */
  star: z.coerce.number().int().min(1).max(5).optional(),
  town: z.string().trim().max(60).optional(),
  kind: z.enum(VEHICLE_KINDS).optional(),
  ac: z.enum(['true', 'false']).optional(),
  peak: z.enum(['true', 'false']).optional(),
  vehicle_id: id24.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type ListCatalogueQuery = z.infer<typeof listCatalogueQuerySchema>;

// ---- Destinations ----------------------------------------------------------

/** A stretch of the year (month-day, either end inclusive) when prices go up. May wrap the new year. */
export const peakSeasonSchema = z.object({ from: MMDD, to: MMDD });

export const destinationInputSchema = z.object({
  name: z.string().trim().min(2, 'Enter the destination name').max(80),
  region: z.string().trim().max(80).default(''),
  description: z.string().trim().max(2000).default(''),
  best_time: z.string().trim().max(200).default(''),
  cover_image_url: optUrl.default(''),
  /** Towns where guests stay overnight. */
  stay_points: shortList(50, 60).default([]),
  /** Places worth visiting. */
  sights: shortList(100, 80).default([]),
  peak_seasons: z.array(peakSeasonSchema).max(8).default([]),
  /** Added to hotel and transport prices inside a peak season. */
  peak_markup_percent: z.number().int().min(0).max(300).default(0),
  is_active: z.boolean().default(true),
});
export type DestinationInput = z.infer<typeof destinationInputSchema>;
export const destinationUpdateSchema = destinationInputSchema.partial().strict();
export type DestinationDto = DestinationInput & { id: string; created_at: string };

// ---- Hotels ----------------------------------------------------------------

export const MEAL_PLANS = ['ep', 'cp', 'map', 'ap'] as const;
export type MealPlan = (typeof MEAL_PLANS)[number];
export const MEAL_PLAN_LABEL: Record<MealPlan, string> = {
  ep: 'Room only',
  cp: 'With breakfast',
  map: 'Breakfast and dinner',
  ap: 'All meals',
};

/** Prices are per room per night for two adults. A meal plan left empty is not offered. */
export const roomTypeSchema = z
  .object({
    name: z.string().trim().min(1, 'Name the room').max(60),
    max_occupancy: z.number().int().min(1).max(20).default(3),
    ep_paise: paise.nullable().default(null),
    cp_paise: paise.nullable().default(null),
    map_paise: paise.nullable().default(null),
    ap_paise: paise.nullable().default(null),
    extra_adult_paise: paise.default(0),
    child_with_bed_paise: paise.default(0),
    child_no_bed_paise: paise.default(0),
  })
  .refine((r) => [r.ep_paise, r.cp_paise, r.map_paise, r.ap_paise].some((v) => v !== null), {
    message: 'Enter at least one price',
    path: ['cp_paise'],
  });
export type RoomType = z.infer<typeof roomTypeSchema>;

export const hotelInputSchema = z.object({
  name: z.string().trim().min(2, 'Enter the hotel name').max(100),
  destination_id: id24,
  stay_point: z.string().trim().max(60).default(''),
  star: z.number().int().min(1).max(5).default(3),
  address: z.string().trim().max(300).default(''),
  phone: z.string().trim().max(30).default(''),
  room_types: z.array(roomTypeSchema).max(20).default([]),
  is_active: z.boolean().default(true),
});
export type HotelInput = z.infer<typeof hotelInputSchema>;
export const hotelUpdateSchema = hotelInputSchema.partial().strict();
export type HotelDto = HotelInput & { id: string; created_at: string; destination_name: string };

// ---- Vehicles --------------------------------------------------------------

export const vehicleInputSchema = z.object({
  name: z.string().trim().min(2, 'Enter the vehicle name').max(60),
  kind: z.enum(VEHICLE_KINDS).default('sedan'),
  capacity: z.number().int().min(1).max(60).default(4),
  ac: z.boolean().default(true),
  notes: z.string().trim().max(300).default(''),
  is_active: z.boolean().default(true),
});
export type VehicleInput = z.infer<typeof vehicleInputSchema>;
export const vehicleUpdateSchema = vehicleInputSchema.partial().strict();
export type VehicleDto = VehicleInput & { id: string; created_at: string };

// ---- Routes (transfers and sightseeing runs, priced per vehicle) -------------

export const routePriceSchema = z.object({ vehicle_id: id24, price_paise: paise });
export const routeInputSchema = z.object({
  destination_id: id24,
  from_point: z.string().trim().min(2, 'Where does it start?').max(80),
  to_point: z.string().trim().min(2, 'Where does it end?').max(80),
  distance_km: z.number().min(0).max(5000).nullable().default(null),
  duration_hours: z.number().min(0).max(100).nullable().default(null),
  prices: z
    .array(routePriceSchema)
    .max(30)
    .refine((p) => new Set(p.map((x) => x.vehicle_id)).size === p.length, 'A vehicle is listed twice')
    .default([]),
  is_active: z.boolean().default(true),
});
export type RouteInput = z.infer<typeof routeInputSchema>;
export const routeUpdateSchema = routeInputSchema.partial().strict();
export type RouteDto = Omit<RouteInput, 'prices'> & {
  id: string;
  created_at: string;
  destination_name: string;
  prices: { vehicle_id: string; vehicle_name: string; price_paise: number }[];
};

// ---- Activities ------------------------------------------------------------

export const activityInputSchema = z.object({
  name: z.string().trim().min(2, 'Enter the activity name').max(100),
  destination_id: id24,
  description: z.string().trim().max(1000).default(''),
  price_per_person_paise: paise.default(0),
  duration_hours: z.number().min(0).max(100).nullable().default(null),
  is_active: z.boolean().default(true),
});
export type ActivityInput = z.infer<typeof activityInputSchema>;
export const activityUpdateSchema = activityInputSchema.partial().strict();
export type ActivityDto = ActivityInput & { id: string; created_at: string; destination_name: string };
