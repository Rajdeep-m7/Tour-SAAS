import { Schema, model } from 'mongoose';
import { VEHICLE_KINDS } from '@toursaas/contracts';
import { tenantPlugin } from '@/shared/tenant/plugin';

/**
 * Field names match the contracts (snake_case), so records travel to the screens without mapping.
 * Money is in paise. Sub-documents have no _id of their own.
 */
const NO_ID = { _id: false };
const str = { type: String, default: '' };
const rate = { type: Number, default: null };

const destinationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    region: str,
    description: str,
    best_time: str,
    cover_image_url: str,
    stay_points: { type: [String], default: [] },
    sights: { type: [String], default: [] },
    peak_seasons: { type: [new Schema({ from: String, to: String }, NO_ID)], default: [] },
    peak_markup_percent: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
destinationSchema.plugin(tenantPlugin);
destinationSchema.index({ org_id: 1, name: 1 }, { unique: true });

const roomTypeSchema = new Schema(
  {
    name: { type: String, required: true },
    max_occupancy: { type: Number, default: 3 },
    ep_paise: rate,
    cp_paise: rate,
    map_paise: rate,
    ap_paise: rate,
    extra_adult_paise: { type: Number, default: 0 },
    child_with_bed_paise: { type: Number, default: 0 },
    child_no_bed_paise: { type: Number, default: 0 },
  },
  NO_ID,
);

const hotelSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    destination_id: { type: Schema.Types.ObjectId, ref: 'CatalogueDestination', required: true },
    stay_point: str,
    star: { type: Number, default: 3 },
    address: str,
    phone: str,
    room_types: { type: [roomTypeSchema], default: [] },
    is_active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
hotelSchema.plugin(tenantPlugin);
hotelSchema.index({ org_id: 1, destination_id: 1, name: 1 });

const vehicleSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    kind: { type: String, enum: VEHICLE_KINDS, default: 'sedan' },
    capacity: { type: Number, default: 4 },
    ac: { type: Boolean, default: true },
    notes: str,
    is_active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
vehicleSchema.plugin(tenantPlugin);
vehicleSchema.index({ org_id: 1, name: 1 }, { unique: true });

const routeSchema = new Schema(
  {
    destination_id: { type: Schema.Types.ObjectId, ref: 'CatalogueDestination', required: true },
    from_point: { type: String, required: true, trim: true },
    to_point: { type: String, required: true, trim: true },
    distance_km: { type: Number, default: null },
    duration_hours: { type: Number, default: null },
    prices: {
      type: [new Schema({ vehicle_id: { type: Schema.Types.ObjectId, ref: 'CatalogueVehicle', required: true }, price_paise: { type: Number, required: true } }, NO_ID)],
      default: [],
    },
    is_active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
routeSchema.plugin(tenantPlugin);
routeSchema.index({ org_id: 1, destination_id: 1 });
routeSchema.index({ org_id: 1, 'prices.vehicle_id': 1 });

const activitySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    destination_id: { type: Schema.Types.ObjectId, ref: 'CatalogueDestination', required: true },
    description: str,
    price_per_person_paise: { type: Number, default: 0 },
    duration_hours: { type: Number, default: null },
    is_active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
activitySchema.plugin(tenantPlugin);
activitySchema.index({ org_id: 1, destination_id: 1, name: 1 });

export const DestinationModel = model('CatalogueDestination', destinationSchema);
export const HotelModel = model('CatalogueHotel', hotelSchema);
export const VehicleModel = model('CatalogueVehicle', vehicleSchema);
export const RouteModel = model('CatalogueRoute', routeSchema);
export const ActivityModel = model('CatalogueActivity', activitySchema);
