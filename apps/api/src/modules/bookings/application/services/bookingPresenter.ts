import type { BookingDto, BookingListItemDto } from '@toursaas/contracts';
import { derive } from '../../domain/booking.logic';
import type { StoredBooking } from '../../domain/booking.repository.port';

/** Turns a stored booking into what the screens get, with the money worked out as of `today`. */
export const toListItem = (b: StoredBooking, today: string): BookingListItemDto => {
  const d = derive(b, today);
  return {
    id: b.id, code: b.code, status: b.status, itinerary_id: b.itinerary_id, title: b.title, customer_name: b.customer_name, customer_phone: b.customer_phone,
    destination_name: b.destination_name, start_date: b.start_date, total_paise: b.total_paise, paid_paise: b.paid_paise,
    balance_paise: d.balance_paise, payment_status: d.payment_status, overdue: d.overdue, next_due_date: d.next_due_date,
    created_at: b.createdAt.toISOString(),
  };
};

export const toDto = (b: StoredBooking, today: string, names: Map<string, string>): BookingDto => {
  const d = derive(b, today);
  return {
    ...toListItem(b, today),
    itinerary_code: b.itinerary_code, end_date: b.end_date, nights: b.nights, adults: b.adults, children: b.children,
    option_name: b.option_name, next_due_paise: d.next_due_paise, notes: b.notes, cancel_reason: b.cancel_reason,
    schedule: b.schedule.map((s, i) => ({ ...s, paid_paise: d.instalments[i]!.paid_paise, overdue: d.instalments[i]!.overdue })),
    payments: [...b.payments]
      .sort((x, y) => (x.paid_on === y.paid_on ? x.createdAt.getTime() - y.createdAt.getTime() : x.paid_on < y.paid_on ? -1 : 1))
      .map((p) => ({
        id: p.id, amount_paise: p.amount_paise, paid_on: p.paid_on, mode: p.mode, reference: p.reference, note: p.note,
        recorded_by_name: names.get(p.recordedBy) ?? null, created_at: p.createdAt.toISOString(),
      })),
  };
};
