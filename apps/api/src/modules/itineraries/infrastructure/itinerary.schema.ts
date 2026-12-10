import { Schema, model } from 'mongoose';
import { ITINERARY_STATUSES, PRICING_MODES, PROPOSAL_ACTIONS } from '@toursaas/contracts';
import { tenantPlugin } from '@/shared/tenant/plugin';

const NO_ID = { _id: false };
const oid = (ref: string) => ({ type: Schema.Types.ObjectId, ref });

const daySchema = new Schema(
  {
    title: { type: String, default: '' },
    description: { type: String, default: '' },
    stay_point: { type: String, default: '' },
    route_ids: { type: [oid('CatalogueRoute')], default: [] },
    activity_ids: { type: [oid('CatalogueActivity')], default: [] },
  },
  NO_ID,
);
const stay = new Schema({ day: Number, hotel_id: oid('CatalogueHotel'), room_name: String, meal_plan: String }, NO_ID);
const optionSchema = new Schema({ name: String, stays: { type: [stay], default: [] }, markup_percent: { type: Number, default: null } }, NO_ID);

const itinerarySchema = new Schema(
  {
    code: { type: String, required: true },
    status: { type: String, enum: ITINERARY_STATUSES, default: 'draft' },
    created_by: oid('User'),
    title: { type: String, required: true },
    lead_id: { ...oid('Lead'), default: null },
    customer_name: { type: String, required: true },
    customer_phone: { type: String, default: '' },
    destination_id: { ...oid('CatalogueDestination'), required: true },
    start_date: { type: String, default: null },
    nights: { type: Number, required: true },
    adults: { type: Number, default: 2 },
    children_with_bed: { type: Number, default: 0 },
    children_no_bed: { type: Number, default: 0 },
    rooms: { type: Number, default: 1 },
    vehicle_id: { ...oid('CatalogueVehicle'), default: null },
    vehicle_count: { type: Number, default: 1 },
    days: { type: [daySchema], default: [] },
    options: { type: [optionSchema], default: [] },
    pricing_mode: { type: String, enum: PRICING_MODES, default: 'auto' },
    markup_percent: { type: Number, default: 15 },
    discount_paise: { type: Number, default: 0 },
    gst_percent: { type: Number, default: 5 },
    notes: { type: String, default: '' },
    share_token: { type: String, default: null },
    shared_at: { type: Date, default: null },
    response: {
      type: new Schema({ action: { type: String, enum: PROPOSAL_ACTIONS }, option_name: { type: String, default: null }, message: { type: String, default: '' }, at: Date }, NO_ID),
      default: null,
    },
  },
  { timestamps: true },
);
itinerarySchema.plugin(tenantPlugin);
itinerarySchema.index({ org_id: 1, code: 1 }, { unique: true });
itinerarySchema.index({ org_id: 1, createdAt: -1 });
// The public link looks an itinerary up by token alone, across agencies.
itinerarySchema.index({ share_token: 1 }, { unique: true, partialFilterExpression: { share_token: { $type: 'string' } } });

export const ItineraryModel = model('Itinerary', itinerarySchema);
