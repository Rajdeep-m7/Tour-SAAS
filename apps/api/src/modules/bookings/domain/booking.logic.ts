import type { BookingStatus, InstalmentInput, PaymentStatus } from '@toursaas/contracts';

/** Today in India (IST) as 2027-03-10. Due dates are compared as plain dates, so the zone matters. */
export const istToday = (now: Date): string => new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);

const addDays = (iso: string, n: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * The payment plan a new booking starts with: 30% advance today, the rest a week before travel
 * (never earlier than today). Without a travel date it is one payment with no due date.
 */
export function defaultSchedule(total: number, startDate: string | null, today: string): InstalmentInput[] {
  if (!startDate) return [{ label: 'Full payment', due_date: null, amount_paise: total }];
  const advance = Math.round(total * 0.3);
  if (advance <= 0 || advance >= total) return [{ label: 'Full payment', due_date: today, amount_paise: total }];
  const balanceDue = addDays(startDate, -7);
  return [
    { label: 'Advance (30%)', due_date: today, amount_paise: advance },
    { label: 'Balance', due_date: balanceDue < today ? today : balanceDue, amount_paise: total - advance },
  ];
}

export interface Derived {
  balance_paise: number;
  payment_status: PaymentStatus;
  /** Money paid fills the instalments in order; this is each one's covered amount and whether it is late. */
  instalments: { paid_paise: number; overdue: boolean }[];
  overdue: boolean;
  next_due_date: string | null;
  next_due_paise: number;
}

/** Everything that follows from the total, the payments so far and the schedule. Pure. */
export function derive(
  b: { total_paise: number; paid_paise: number; schedule: InstalmentInput[]; status: BookingStatus },
  today: string,
): Derived {
  let left = b.paid_paise;
  const active = b.status !== 'cancelled';
  const instalments = b.schedule.map((s) => {
    const covered = Math.min(s.amount_paise, left);
    left -= covered;
    return { paid_paise: covered, overdue: active && covered < s.amount_paise && s.due_date !== null && s.due_date < today };
  });
  const balance = Math.max(0, b.total_paise - b.paid_paise);
  const firstOpen = b.schedule.findIndex((s, i) => instalments[i]!.paid_paise < s.amount_paise);
  const next = firstOpen >= 0 ? b.schedule[firstOpen]! : null;
  return {
    balance_paise: balance,
    payment_status: b.paid_paise >= b.total_paise ? 'paid' : b.paid_paise > 0 ? 'part_paid' : 'unpaid',
    instalments,
    overdue: instalments.some((i) => i.overdue),
    next_due_date: active && balance > 0 ? (next?.due_date ?? null) : null,
    next_due_paise: active && balance > 0 ? (next ? next.amount_paise - instalments[firstOpen]!.paid_paise : balance) : 0,
  };
}
