import type { RequestHandler, Router } from 'express';
import type { IdentityPublicContract } from '@/modules/identity/identity.public';
import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import type { ItinerariesPublicContract } from '@/modules/itineraries/itineraries.public';
import {
  BookingSupport, CancelBookingUseCase, CompleteBookingUseCase, CreateBookingUseCase, GetBookingUseCase, ListBookingsUseCase,
  RecordPaymentUseCase, RemovePaymentUseCase, UpdateBookingUseCase,
} from './application/usecases/bookings.usecases';
import { derive } from './domain/booking.logic';
import { MongoBookingRepository } from './infrastructure/mongoBooking.adapter';
import { buildBookingsRouter } from './interface/bookings.route';
import type { BookingsPublicContract } from './bookings.public';

export interface BookingsDeps {
  itineraries: ItinerariesPublicContract;
  identity: IdentityPublicContract;
  organizations: OrganizationsPublicContract;
  authenticate: RequestHandler;
}
export interface BookingsContainer {
  contract: BookingsPublicContract;
  buildRouter: () => Router;
}

export function buildBookingsContainer({ itineraries, identity, organizations, authenticate }: BookingsDeps): BookingsContainer {
  const support = new BookingSupport(new MongoBookingRepository(), identity);
  const deps = {
    create: new CreateBookingUseCase(support, itineraries, organizations),
    list: new ListBookingsUseCase(support),
    get: new GetBookingUseCase(support),
    update: new UpdateBookingUseCase(support),
    pay: new RecordPaymentUseCase(support),
    unpay: new RemovePaymentUseCase(support),
    cancel: new CancelBookingUseCase(support),
    complete: new CompleteBookingUseCase(support),
  };
  const contract: BookingsPublicContract = {
    async totals(actor) {
      const today = support.today();
      const t = await support.repo.summarize(actor.role === 'sales' ? actor.userId : undefined, today, `${today.slice(0, 7)}-01`);
      return { ...t, pending_paise: Math.max(0, t.booked_paise - t.collected_paise) };
    },
    async listUpcoming(actor, days, limit) {
      const today = support.today();
      const end = new Date(`${today}T00:00:00Z`);
      end.setUTCDate(end.getUTCDate() + days);
      const rows = await support.repo.listStartingBetween(today, end.toISOString().slice(0, 10), actor.role === 'sales' ? actor.userId : undefined, limit);
      return rows.map((b) => ({
        id: b.id, code: b.code, title: b.title, customer_name: b.customer_name, destination_name: b.destination_name, start_date: b.start_date!,
        days_to_go: Math.round((Date.parse(`${b.start_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000),
        balance_paise: Math.max(0, b.total_paise - b.paid_paise),
      }));
    },
    async listDuePayments(actor, withinDays, limit) {
      const today = support.today();
      const until = new Date(`${today}T00:00:00Z`);
      until.setUTCDate(until.getUTCDate() + withinDays);
      const rows = await support.repo.listDueBy(until.toISOString().slice(0, 10), actor.role === 'sales' ? actor.userId : undefined, limit);
      return rows.map((b) => {
        const d = derive(b, today);
        return { id: b.id, code: b.code, customer_name: b.customer_name, due_date: d.next_due_date ?? today, due_paise: d.next_due_paise, overdue: d.overdue };
      });
    },
  };
  return { contract, buildRouter: () => buildBookingsRouter(deps, authenticate) };
}
