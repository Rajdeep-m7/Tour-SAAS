import { Schema, model } from 'mongoose';
import { tenantPlugin } from '@/shared/tenant/plugin';

/** "This person has seen this notification." Old marks expire by themselves. */
const schema = new Schema({
  user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  key: { type: String, required: true },
  createdAt: { type: Date, default: () => new Date(), expires: 60 * 24 * 3600 },
});
schema.plugin(tenantPlugin);
schema.index({ org_id: 1, user_id: 1, key: 1 }, { unique: true });

export const NotificationReadModel = model('NotificationRead', schema);
