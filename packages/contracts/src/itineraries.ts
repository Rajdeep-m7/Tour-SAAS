import { z } from 'zod';
import { MEAL_PLANS } from './catalogue';

const id24 = z.string().regex(/^[a-f\d]{24}$/i);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2027-03-10');
const paise = z.number().int().min(0).max(100_000_000_00);

export const ITINERARY_STATUSES = ['draft', 'shared', 'changes_requested', 'approved'] as const;
export const itineraryStatusSchema = z.enum(ITINERARY_STATUSES);
export type ItineraryStatus = z.infer<typeof itineraryStatusSchema>;

export const PRICING_MODES = ['auto', 'peak', 'normal'] as const;
export type PricingMode = (typeof PRICING_MODES)[number];

/** One day of the trip. `stay_point` is where guests sleep that night; empty on the last day. */
export const itineraryDaySchema = z.object({
  title: z.string().trim().max(120).default(''),
  description: z.string().trim().max(2000).default(''),
  stay_point: z.string().trim().max(60).default(''),
  route_ids: z.array(id24).max(10).default([]),
  activity_ids: z.array(id24).max(10).default([]),
});
export type ItineraryDay = z.infer<typeof itineraryDaySchema>;

/** Which hotel and room is used on a night (day number starts at 1) under one price option. */
export const hotelStaySchema = z.object({
  day: z.number().int().min(1).max(60),
  hotel_id: id24,
  room_name: z.string().trim().min(1).max(60),
  meal_plan: z.enum(MEAL_PLANS).default('cp'),
});
export type HotelStay = z.infer<typeof hotelStaySchema>;

/** A price option the customer can pick, e.g. "3 star" and "4 star". */
export const hotelOptionSchema = z.object({
  name: z.string().trim().min(1, 'Name this option').max(60),
  stays: z.array(hotelStaySchema).max(60).default([]),
  /** Overrides the agency-wide markup for this option. */
  markup_percent: z.number().min(0).max(300).nullable().default(null),
});
export type HotelOption = z.infer<typeof hotelOptionSchema>;

const tripShape = {
  title: z.string().trim().min(2, 'Give the trip a title').max(120),
  lead_id: id24.nullable().default(null),
  customer_name: z.string().trim().min(2, 'Enter the customer name').max(80),
  customer_phone: z.string().trim().max(20).default(''),
  destination_id: id24,
  start_date: isoDate.nullable().default(null),
  nights: z.number().int().min(1).max(60),
  adults: z.number().int().min(1).max(50).default(2),
  children_with_bed: z.number().int().min(0).max(20).default(0),
  children_no_bed: z.number().int().min(0).max(20).default(0),
  rooms: z.number().int().min(1).max(25).default(1),
  vehicle_id: id24.nullable().default(null),
  vehicle_count: z.number().int().min(1).max(10).default(1),
  /** Use the cab for sightseeing and transfers. */
  days: z.array(itineraryDaySchema).max(61).default([]),
  options: z.array(hotelOptionSchema).max(4).default([]),
  pricing_mode: z.enum(PRICING_MODES).default('auto'),
  markup_percent: z.number().min(0).max(300).default(15),
  discount_paise: paise.default(0),
  gst_percent: z.number().min(0).max(40).default(5),
  notes: z.string().trim().max(2000).default(''),
};
export const itineraryInputSchema = z.object(tripShape).superRefine((v, ctx) => {
  v.options.forEach((o, i) =>
    o.stays.forEach((s, j) => {
      if (s.day > v.days.length) ctx.addIssue({ code: 'custom', path: ['options', i, 'stays', j, 'day'], message: 'That day is not in the itinerary' });
    }),
  );
});
export type ItineraryInput = z.infer<typeof itineraryInputSchema>;
export const itineraryUpdateSchema = z.object(tripShape).partial().strict();

export interface QuoteLine {
  label: string;
  amount_paise: number;
}
export interface OptionQuote {
  name: string;
  hotel_paise: number;
  transport_paise: number;
  activities_paise: number;
  base_paise: number;
  markup_percent: number;
  markup_paise: number;
  discount_paise: number;
  taxable_paise: number;
  gst_paise: number;
  total_paise: number;
  per_person_paise: number;
  hotel_lines: QuoteLine[];
  /** Things worth telling the agent, e.g. a night with no hotel chosen. */
  warnings: string[];
}
export interface QuoteDto {
  transport_lines: QuoteLine[];
  activity_lines: QuoteLine[];
  options: OptionQuote[];
}

/** What the customer answered on the share page. */
export const PROPOSAL_ACTIONS = ['approved', 'changes_requested'] as const;
export type ProposalAction = (typeof PROPOSAL_ACTIONS)[number];
export interface ProposalResponse {
  action: ProposalAction;
  /** The price option the customer chose (approval only). */
  option_name: string | null;
  message: string;
  at: string;
}
export const proposalResponseSchema = z
  .object({
    action: z.enum(PROPOSAL_ACTIONS),
    option_name: z.string().trim().max(60).nullable().default(null),
    message: z.string().trim().max(1000).default(''),
  })
  .superRefine((v, ctx) => {
    if (v.action === 'changes_requested' && !v.message) ctx.addIssue({ code: 'custom', path: ['message'], message: 'Tell us what you would like changed' });
  });
export type ProposalResponseInput = z.infer<typeof proposalResponseSchema>;

/** The link an agent sends. `path` is relative to the web origin. */
export interface ShareDto {
  token: string;
  path: string;
  shared_at: string;
  status: ItineraryStatus;
}
export const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,64}$/;

export type ItineraryDto = ItineraryInput & {
  id: string;
  share: { token: string; path: string; shared_at: string } | null;
  response: ProposalResponse | null;
  code: string;
  status: ItineraryStatus;
  destination_name: string;
  created_at: string;
  updated_at: string;
  quote: QuoteDto;
};
export type ItineraryListItemDto = Pick<
  ItineraryDto,
  'id' | 'code' | 'title' | 'customer_name' | 'customer_phone' | 'destination_name' | 'start_date' | 'nights' | 'adults' | 'status' | 'created_at'
> & { from_paise: number | null };

export const listItinerariesQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  status: itineraryStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// ---- The customer's view (preview now, share link next) ---------------------

export interface ProposalDay {
  day: number;
  date: string | null;
  title: string;
  description: string;
  stay_point: string;
  transfers: string[];
  activities: { name: string; description: string }[];
}
export interface ProposalHotel {
  hotel_name: string;
  star: number;
  stay_point: string;
  room_name: string;
  meal_plan: string;
  first_night: number;
  nights: number;
}
export interface ProposalOption {
  name: string;
  total_paise: number;
  per_person_paise: number;
  hotels: ProposalHotel[];
}
/** What a traveller may see. No markup, no costs, no bank details. */
export interface ProposalDto {
  code: string;
  title: string;
  status: ItineraryStatus;
  customer_name: string;
  destination_name: string;
  start_date: string | null;
  end_date: string | null;
  nights: number;
  adults: number;
  children_with_bed: number;
  children_no_bed: number;
  rooms: number;
  vehicle: string | null;
  notes: string;
  days: ProposalDay[];
  options: ProposalOption[];
  gst_percent: number;
  /** The customer's answer so far, if any. */
  response: ProposalResponse | null;
  agency: {
    name: string; phone: string; email: string; address: string; website: string;
    logo_url: string; brand_color: string;
    inclusions: string; exclusions: string; terms: string; cancellation_policy: string;
  };
}
