import type { NotificationReadPort } from '../domain/notificationRead.port';
import { NotificationReadModel } from './notificationRead.schema';

export class MongoNotificationReadRepository implements NotificationReadPort {
  async seen(userId: string, keys: string[]) {
    if (!keys.length) return new Set<string>();
    const rows = await NotificationReadModel.find({ user_id: userId, key: { $in: keys } }).lean();
    return new Set(rows.map((r) => r.key));
  }

  async markSeen(userId: string, keys: string[]) {
    if (!keys.length) return;
    // Upsert each key; a duplicate just means it was already marked.
    await Promise.all(
      keys.map((key) => NotificationReadModel.updateOne({ user_id: userId, key }, { $setOnInsert: { user_id: userId, key } }, { upsert: true })),
    );
  }
}
