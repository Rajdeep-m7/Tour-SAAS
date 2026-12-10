import type { RequestHandler, Router } from 'express';
import type { BookingsPublicContract } from '@/modules/bookings/bookings.public';
import type { ItinerariesPublicContract } from '@/modules/itineraries/itineraries.public';
import type { LeadsPublicContract } from '@/modules/leads/leads.public';
import { NotificationService } from './application/notifications.usecases';
import { MongoNotificationReadRepository } from './infrastructure/mongoNotificationRead.adapter';
import { buildNotificationsRouter } from './interface/notifications.route';

export interface NotificationsDeps {
  itineraries: ItinerariesPublicContract;
  bookings: BookingsPublicContract;
  leads: LeadsPublicContract;
  authenticate: RequestHandler;
}

export function buildNotificationsContainer({ itineraries, bookings, leads, authenticate }: NotificationsDeps): { buildRouter: () => Router } {
  const svc = new NotificationService(itineraries, bookings, leads, new MongoNotificationReadRepository());
  return { buildRouter: () => buildNotificationsRouter(svc, authenticate) };
}
