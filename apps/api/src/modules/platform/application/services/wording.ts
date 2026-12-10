import { PLANS, type PlanKey } from '@toursaas/contracts';

const IST_OFFSET = '+05:30';

/** The last moment of a calendar day in India, for "paid days end on this date". Null if the date does not exist. */
export function endOfDayIst(isoDay: string): Date | null {
  const hit = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay);
  if (!hit) return null;
  const [y, m, day] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  // JavaScript quietly turns 31 February into 3 March, so check the day really exists.
  const check = new Date(Date.UTC(y, m - 1, day));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== day) return null;
  return new Date(`${isoDay}T23:59:59.999${IST_OFFSET}`);
}

/** 31 Mar 2027, as the agency owner would write it. */
export const showDay = (d: Date): string =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

const planLine = (plan: PlanKey, endsAt: Date | null) =>
  endsAt ? `${PLANS[plan].name} until ${showDay(endsAt)}` : PLANS[plan].name;

/** "Free to Individual until 31 Mar 2027", or what changed if only the end date moved. */
export function planChangeSummary(
  before: { plan: PlanKey; endsAt: Date | null },
  after: { plan: PlanKey; endsAt: Date | null },
): string {
  if (before.plan === after.plan && after.plan !== 'free') {
    return `${PLANS[after.plan].name}: end date changed from ${before.endsAt ? showDay(before.endsAt) : 'none'} to ${after.endsAt ? showDay(after.endsAt) : 'none'}`;
  }
  if (before.plan === after.plan) return `${PLANS[after.plan].name}: no change`;
  return `${planLine(before.plan, before.endsAt)} to ${planLine(after.plan, after.endsAt)}`;
}

/** The calendar day in India for this moment, as YYYY-MM-DD. */
export const istDay = (d: Date): string => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

/** A YYYY-MM-DD day plus `n` days, as YYYY-MM-DD. Pure calendar arithmetic, no time zones. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The month `back` months before the one holding `day`, as YYYY-MM. */
export function monthBefore(day: string, back: number): string {
  const [y, m] = day.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 - back, 1));
  return d.toISOString().slice(0, 7);
}

/** The last moment of the month (India time) that holds `day`. */
export function endOfMonthIst(day: string): Date {
  const [y, m] = day.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return endOfDayIst(`${day.slice(0, 7)}-${String(last).padStart(2, '0')}`)!;
}

export const rupeesText = (paise: number): string =>
  `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(paise / 100)}`;

const limitText = (v: number | 'unlimited' | null, plan: number | null): string =>
  v === null ? `plan default (${plan === null ? 'unlimited' : plan})` : v === 'unlimited' ? 'unlimited' : String(v);

/** "Itineraries a month: plan default (100) to 250. People: unlimited to plan default (10)." */
export function limitsChangeSummary(
  before: { itinerariesPerMonth: number | 'unlimited' | null; members: number | 'unlimited' | null },
  after: { itinerariesPerMonth: number | 'unlimited' | null; members: number | 'unlimited' | null },
  planLimits: { itinerariesPerMonth: number | null; members: number | null },
): string {
  const parts: string[] = [];
  if (before.itinerariesPerMonth !== after.itinerariesPerMonth) {
    parts.push(`Itineraries a month: ${limitText(before.itinerariesPerMonth, planLimits.itinerariesPerMonth)} to ${limitText(after.itinerariesPerMonth, planLimits.itinerariesPerMonth)}`);
  }
  if (before.members !== after.members) {
    parts.push(`People: ${limitText(before.members, planLimits.members)} to ${limitText(after.members, planLimits.members)}`);
  }
  return parts.join('. ');
}
