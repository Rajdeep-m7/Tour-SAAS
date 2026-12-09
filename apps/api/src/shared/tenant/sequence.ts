import { Schema, model } from 'mongoose';
import { tenantPlugin } from './plugin';

/** One running number per agency and kind (itinerary, booking, receipt...). */
const counterSchema = new Schema({ key: { type: String, required: true }, seq: { type: Number, default: 0 } });
counterSchema.plugin(tenantPlugin);
counterSchema.index({ org_id: 1, key: 1 }, { unique: true });

export const Counter = model('Counter', counterSchema);

/**
 * Next code such as `IT-00042`. One atomic increment, so two people creating at once can never
 * get the same number. Numbers are per agency. Must run inside runWithTenant().
 */
export const nextCode = async (key: string, prefix: string): Promise<string> => {
  const counter = await Counter.findOneAndUpdate(
    { key },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return `${prefix}-${String(counter.seq).padStart(5, '0')}`;
};
