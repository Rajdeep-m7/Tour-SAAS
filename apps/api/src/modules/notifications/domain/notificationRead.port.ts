export interface NotificationReadPort {
  seen(userId: string, keys: string[]): Promise<Set<string>>;
  markSeen(userId: string, keys: string[]): Promise<void>;
}
