import { Schema, model } from 'mongoose';
import { BOOKING_STATUSES, PAYMENT_MODES } from '@toursaas/contracts';
import { tenantPlugin } from '@/shared/tenant/plugin';

const oid = (ref: string) => ({ type: Schema.Types.ObjectId, ref });

const paymentSchema = new Schema(
  {
    amount_paise: { type: Number, required: true },
    paid_on: { type: String, required: true },
    mode: { type: String, enum: PAYMENT_MODES, required: true },
    reference: { type: String, default: '' },
    note: { type: String, default: '' },
    recorded_by: oid('User'),
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
const instalmentSchema = new Schema(
  { label: String, due_date: { type: String, default: null }, amount_paise: Number },
  { _id: false },
);

const bookingSchema = new Schema(
  {
    code: { type: String, required: true },
    status: { type: String, enum: BOOKING_STATUSES, default: 'confirmed' },
    itinerary_id: { ...oid('Itinerary'), required: true },
    itinerary_code: String,
    title: String,
    customer_name: String,
    customer_phone: { type: String, default: '' },
    destination_name: String,
    start_date: { type: String, default: null },
    end_date: { type: String, default: null },
    nights: Number,
    adults: Number,
    children: { type: Number, default: 0 },
    option_name: { type: String, default: null },
    total_paise: { type: Number, required: true },
    paid_paise: { type: Number, default: 0 },
    notes: { type: String, default: '' },
    cancel_reason: { type: String, default: null },
    schedule: { type: [instalmentSchema], default: [] },
    payments: { type: [paymentSchema], default: [] },
    next_due_date: { type: String, default: null },
    owner_id: oid('User'),
    created_by: oid('User'),
  },
  { timestamps: true },
);
bookingSchema.plugin(tenantPlugin);
bookingSchema.index({ org_id: 1, code: 1 }, { unique: true });
// One booking per itinerary.
bookingSchema.index({ org_id: 1, itinerary_id: 1 }, { unique: true });
bookingSchema.index({ org_id: 1, createdAt: -1 });
bookingSchema.index({ org_id: 1, status: 1, next_due_date: 1 });

export const BookingModel = model('Booking', bookingSchema);
