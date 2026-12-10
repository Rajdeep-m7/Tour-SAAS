import type { LeadSource, LeadStatus } from '@toursaas/contracts';

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** Paise to "₹90,000" (Indian digit grouping). */
export const rupees = (paise: number | null | undefined): string =>
  paise === null || paise === undefined ? '—' : `₹${inr.format(Math.round(paise / 100))}`;

/** "2027-03-10" or an ISO instant to "10 Mar 2027". */
export const fmtDate = (value: string | null | undefined): string => {
  if (!value) return '—';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const fmtDateTime = (iso: string): string =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** A follow-up as a person would say it, and whether it needs attention. */
export function followUpLabel(iso: string | null): { text: string; tone: 'red' | 'amber' | 'slate' } | null {
  if (!iso) return null;
  const when = new Date(iso);
  const diffDays = Math.round((startOfDay(when) - startOfDay(new Date())) / 86_400_000);
  const time = when.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
  if (diffDays < 0) return { text: `Overdue ${-diffDays}d`, tone: 'red' };
  if (diffDays === 0) return { text: `Today ${time}`, tone: 'amber' };
  if (diffDays === 1) return { text: `Tomorrow ${time}`, tone: 'slate' };
  return { text: fmtDate(iso), tone: 'slate' };
}

/** An ISO instant to the value a <input type="datetime-local"> wants, in the browser's time zone. */
export const toLocalInput = (iso: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const fromLocalInput = (value: string): string | null => (value ? new Date(value).toISOString() : null);

export const STATUS_LABEL: Record<LeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  quoted: 'Quoted',
  negotiating: 'Negotiating',
  won: 'Won',
  lost: 'Lost',
};

export const STATUS_TONE: Record<LeadStatus, 'blue' | 'slate' | 'amber' | 'green' | 'red'> = {
  new: 'blue',
  contacted: 'slate',
  quoted: 'amber',
  negotiating: 'amber',
  won: 'green',
  lost: 'red',
};

export const SOURCE_LABEL: Record<LeadSource, string> = {
  manual: 'Added by team',
  phone: 'Phone call',
  walk_in: 'Walk-in',
  referral: 'Referral',
  website: 'Website',
  whatsapp: 'WhatsApp',
  facebook: 'Facebook',
};

/** A tel: / wa.me link needs digits only. */
export const digitsOnly = (phone: string) => phone.replace(/\D/g, '');

export const ITINERARY_STATUS_LABEL: Record<string, string> = { draft: 'Draft', shared: 'Shared', changes_requested: 'Changes asked', approved: 'Approved' };
export const ITINERARY_STATUS_TONE: Record<string, 'slate' | 'blue' | 'amber' | 'green'> = { draft: 'slate', shared: 'blue', changes_requested: 'amber', approved: 'green' };

/** wa.me link that opens WhatsApp with the text ready to send. Without a number, WhatsApp lets the agent pick a contact. */
export function whatsappLink(phone: string, text: string): string {
  let d = digitsOnly(phone);
  if (d.length === 10) d = `91${d}`; // a bare Indian mobile number
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}

/** Two short lines: a greeting and the link. */
export const proposalMessage = (customer: string, agency: string, url: string) =>
  `Hello ${customer}, here is your trip plan from ${agency}. Please have a look and approve it or ask for changes:\n${url}`;

export const BOOKING_STATUS_LABEL: Record<string, string> = { confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled' };
export const BOOKING_STATUS_TONE: Record<string, 'blue' | 'green' | 'red'> = { confirmed: 'blue', completed: 'green', cancelled: 'red' };
export const PAYMENT_STATUS_LABEL: Record<string, string> = { unpaid: 'Unpaid', part_paid: 'Part paid', paid: 'Paid', overdue: 'Overdue' };
export const PAYMENT_STATUS_TONE: Record<string, 'slate' | 'amber' | 'green' | 'red'> = { unpaid: 'slate', part_paid: 'amber', paid: 'green', overdue: 'red' };

/** Today as 2027-03-10 in the browser's zone, for date inputs. */
export const todayInput = (): string => new Date().toLocaleDateString('en-CA');
/** Rupees typed by a person ("12,500.50") to paise; 0 when it is not a number. */
export const toPaiseInput = (s: string): number => {
  const n = Number(s.replace(/,/g, '').trim());
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};
/** Paise to the plain number a rupee input shows ("12500.5"), or "" for zero. */
export const fromPaiseInput = (p: number): string => (p > 0 ? String(p / 100) : '');
