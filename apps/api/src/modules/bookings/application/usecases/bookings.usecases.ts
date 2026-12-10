import type { BookingDto, BookingListItemDto, BookingStatus, InstalmentInput, Page, RecordPaymentInput, UpdateBookingInput } from '@toursaas/contracts';
import { AppError } from '@/shared/errors/AppError';
import { isDuplicateKey } from '@/shared/db/mongoErrors';
import type { AuthContext } from '@/shared/http/authenticate.middleware';
import { nextCode } from '@/shared/tenant/sequence';
import type { IdentityPublicContract } from '@/modules/identity/identity.public';
import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import type { ItinerariesPublicContract } from '@/modules/itineraries/itineraries.public';
import { defaultSchedule, derive, istToday } from '../../domain/booking.logic';
import type { BookingRepositoryPort, StoredBooking } from '../../domain/booking.repository.port';
import { toDto, toListItem } from '../services/bookingPresenter';

type Actor = Pick<AuthContext, 'userId' | 'role' | 'orgId'>;
const scopeFor = (a: Actor): string | undefined => (a.role === 'sales' ? a.userId : undefined);

/** Shared pieces: load with the visibility rule, build the DTO with people's names. */
export class BookingSupport {
  constructor(
    readonly repo: BookingRepositoryPort,
    private readonly identity: IdentityPublicContract,
    readonly now: () => Date = () => new Date(),
  ) {}

  today = () => istToday(this.now());

  async load(actor: Actor, id: string): Promise<StoredBooking> {
    const b = await this.repo.findById(id);
    const mine = scopeFor(actor);
    if (!b || (mine && b.ownerId !== mine)) throw AppError.notFound('Booking not found');
    return b;
  }

  async dto(b: StoredBooking): Promise<BookingDto> {
    const members = await this.identity.listMembers();
    return toDto(b, this.today(), new Map(members.map((m) => [m.user_id, m.name ?? m.phone ?? ''])));
  }

  /** Writes the stored "next due date" after money or the schedule changed, and returns the fresh booking. */
  async refreshDue(b: StoredBooking): Promise<StoredBooking> {
    const next = derive(b, this.today()).next_due_date;
    if (next === b.next_due_date) return b;
    await this.repo.setNextDue(b.id, next);
    return { ...b, next_due_date: next };
  }
}

const sum = (xs: InstalmentInput[]) => xs.reduce((n, x) => n + x.amount_paise, 0);

export class CreateBookingUseCase {
  constructor(private readonly s: BookingSupport, private readonly itineraries: ItinerariesPublicContract, private readonly orgs: OrganizationsPublicContract) {}

  async execute(actor: Actor, itineraryId: string): Promise<BookingDto> {
    const trip = await this.itineraries.getTripForBooking(actor, itineraryId);
    if (!trip) throw AppError.notFound('Itinerary not found');
    if (trip.status !== 'approved') throw AppError.conflict('Only an approved itinerary can be booked. Share it and wait for the customer to approve.', 'NOT_APPROVED');
    if (trip.total_paise <= 0) throw AppError.badRequest('This itinerary has no price yet. Add hotels or services first.', 'NO_PRICE');

    const today = this.s.today();
    const schedule = defaultSchedule(trip.total_paise, trip.start_date, today);
    const base = {
      status: 'confirmed' as const, itinerary_id: trip.id, itinerary_code: trip.code, title: trip.title, customer_name: trip.customer_name,
      customer_phone: trip.customer_phone, destination_name: trip.destination_name, start_date: trip.start_date, end_date: trip.end_date,
      nights: trip.nights, adults: trip.adults, children: trip.children, option_name: trip.option_name, total_paise: trip.total_paise,
      notes: '', schedule, next_due_date: derive({ total_paise: trip.total_paise, paid_paise: 0, schedule, status: 'confirmed' }, today).next_due_date,
      ownerId: trip.owner_id, createdBy: actor.userId,
    };
    for (let attempt = 0; ; attempt++) {
      try {
        const code = await nextCode('booking', `${await this.orgs.getCodePrefix(actor.orgId)}-BK`);
        return await this.s.dto(await this.s.repo.create({ ...base, code }));
      } catch (err) {
        if (isDuplicateKey(err)) {
          // Either the itinerary is already booked, or two people got the same number at once.
          const dupe = String((err as { message?: string }).message ?? '');
          if (dupe.includes('itinerary_id')) throw AppError.conflict('This itinerary already has a booking', 'ALREADY_BOOKED');
          if (attempt < 3) continue;
        }
        throw err;
      }
    }
  }
}

export class ListBookingsUseCase {
  constructor(private readonly s: BookingSupport) {}
  async execute(actor: Actor, q: { q?: string; status?: BookingStatus; payment?: 'unpaid' | 'part_paid' | 'paid' | 'overdue'; from?: string; to?: string; page: number; limit: number }): Promise<Page<BookingListItemDto>> {
    const today = this.s.today();
    const { items, total } = await this.s.repo.list({ ...q, today, ownerId: scopeFor(actor) });
    return { items: items.map((b) => toListItem(b, today)), total, page: q.page, limit: q.limit };
  }
}

export class GetBookingUseCase {
  constructor(private readonly s: BookingSupport) {}
  async execute(actor: Actor, id: string): Promise<BookingDto> {
    return this.s.dto(await this.s.load(actor, id));
  }
}

export class UpdateBookingUseCase {
  constructor(private readonly s: BookingSupport) {}
  async execute(actor: Actor, id: string, patch: UpdateBookingInput): Promise<BookingDto> {
    const b = await this.s.load(actor, id);
    if (b.status === 'cancelled') throw AppError.conflict('A cancelled booking cannot be changed', 'LOCKED');
    const total = patch.total_paise ?? b.total_paise;
    if (total < b.paid_paise) throw AppError.badRequest('The total cannot be less than what has already been paid', 'VALIDATION');
    let schedule = patch.schedule ?? b.schedule;
    if (patch.schedule) {
      if (sum(patch.schedule) !== total) throw AppError.badRequest('The payments must add up to the booking total', 'VALIDATION');
    } else if (total !== b.total_paise && schedule.length) {
      // Total changed alone: the last payment absorbs the difference.
      const last = schedule[schedule.length - 1]!;
      const adjusted = last.amount_paise + (total - b.total_paise);
      if (adjusted < 1) throw AppError.badRequest('Change the payment schedule too, so it adds up to the new total', 'VALIDATION');
      schedule = [...schedule.slice(0, -1), { ...last, amount_paise: adjusted }];
    }
    const next = derive({ total_paise: total, paid_paise: b.paid_paise, schedule, status: b.status }, this.s.today()).next_due_date;
    const updated = await this.s.repo.update(id, { total_paise: total, notes: patch.notes ?? b.notes, schedule, next_due_date: next });
    if (!updated) throw AppError.conflict('A cancelled booking cannot be changed', 'LOCKED');
    return this.s.dto(updated);
  }
}

export class RecordPaymentUseCase {
  constructor(private readonly s: BookingSupport) {}
  async execute(actor: Actor, id: string, input: RecordPaymentInput): Promise<BookingDto> {
    const b = await this.s.load(actor, id);
    if (b.status === 'cancelled') throw AppError.conflict('A cancelled booking cannot take payments', 'LOCKED');
    if (input.paid_on > this.s.today()) throw AppError.badRequest('The payment date cannot be in the future', 'VALIDATION');
    const balance = b.total_paise - b.paid_paise;
    if (input.amount_paise > balance) {
      const inr = (p: number) => `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(p / 100)}`;
      throw AppError.badRequest(`${inr(input.amount_paise)} is more than the balance due. Only ${inr(balance)} can still be received.`, 'OVERPAYMENT');
    }
    const updated = await this.s.repo.addPayment(id, { ...input, recordedBy: actor.userId });
    // The balance check is repeated inside the update; a concurrent payment can make it fail here.
    if (!updated) throw AppError.conflict('The balance changed. Reload and try again.', 'CONFLICT');
    return this.s.dto(await this.s.refreshDue(updated));
  }
}

export class RemovePaymentUseCase {
  constructor(private readonly s: BookingSupport) {}
  async execute(actor: Actor, id: string, paymentId: string): Promise<BookingDto> {
    const b = await this.s.load(actor, id);
    if (b.status === 'cancelled') throw AppError.conflict('A cancelled booking cannot be changed', 'LOCKED');
    const updated = await this.s.repo.removePayment(id, paymentId);
    if (!updated) throw AppError.notFound('Payment not found');
    return this.s.dto(await this.s.refreshDue(updated));
  }
}

export class CancelBookingUseCase {
  constructor(private readonly s: BookingSupport) {}
  async execute(actor: Actor, id: string, reason: string): Promise<BookingDto> {
    await this.s.load(actor, id);
    const updated = await this.s.repo.transition(id, 'cancelled', reason);
    if (!updated) throw AppError.conflict('Only a confirmed booking can be cancelled', 'LOCKED');
    return this.s.dto(updated);
  }
}

export class CompleteBookingUseCase {
  constructor(private readonly s: BookingSupport) {}
  async execute(actor: Actor, id: string): Promise<BookingDto> {
    await this.s.load(actor, id);
    const updated = await this.s.repo.transition(id, 'completed');
    if (!updated) throw AppError.conflict('Only a confirmed booking can be completed', 'LOCKED');
    return this.s.dto(updated);
  }
}
