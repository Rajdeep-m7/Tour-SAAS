import { z } from 'zod';

export type NotificationTone = 'danger' | 'warn' | 'good' | 'info';
export type NotificationKind =
  | 'itinerary_approved'
  | 'itinerary_changes'
  | 'payment_overdue'
  | 'payment_due'
  | 'followups_overdue'
  | 'followups_today';

export interface NotificationDto {
  /** Stable id of the event. It changes when the thing changes (a new due date, a new answer), so it shows up as new again. */
  key: string;
  kind: NotificationKind;
  tone: NotificationTone;
  title: string;
  body: string;
  /** Where to go, relative to the web app. */
  link: string;
  /** When it happened, or when it falls due. */
  at: string;
  read: boolean;
}
export interface NotificationsResponse {
  items: NotificationDto[];
  unread: number;
}

export const markReadSchema = z.union([
  z.object({ all: z.literal(true) }),
  z.object({ keys: z.array(z.string().min(1).max(120)).min(1).max(100) }),
]);
export type MarkReadInput = z.infer<typeof markReadSchema>;
