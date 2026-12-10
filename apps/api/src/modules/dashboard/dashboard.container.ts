import type { RequestHandler, Router } from 'express';
import type { BookingsPublicContract } from '@/modules/bookings/bookings.public';
import type { ItinerariesPublicContract } from '@/modules/itineraries/itineraries.public';
import type { LeadsPublicContract } from '@/modules/leads/leads.public';
import { GetDashboardUseCase } from './application/dashboard.usecase';
import { buildDashboardRouter } from './interface/dashboard.route';

export interface DashboardDeps {
  leads: LeadsPublicContract;
  itineraries: ItinerariesPublicContract;
  bookings: BookingsPublicContract;
  authenticate: RequestHandler;
}

export function buildDashboardContainer({ leads, itineraries, bookings, authenticate }: DashboardDeps): { buildRouter: () => Router } {
  const get = new GetDashboardUseCase(leads, itineraries, bookings);
  return { buildRouter: () => buildDashboardRouter(get, authenticate) };
}
