import { can, type MarkReadInput, type NotificationDto, type NotificationsResponse } from '@toursaas/contracts';
import type { BookingsPublicContract } from '@/modules/bookings/bookings.public';
import type { ItinerariesPublicContract } from '@/modules/itineraries/itineraries.public';
import type { LeadsPublicContract } from '@/modules/leads/leads.public';
import type { AuthContext } from '@/shared/http/authenticate.middleware';
import type { NotificationReadPort } from '../domain/notificationRead.port';

type Actor = Pick<AuthContext, 'userId' | 'role' | 'orgId'>;

const DAY = 86_400_000;
const inr = (p: number) => `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(p / 100))}`;
const istDate = (now: Date) => new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
const rank = { danger: 0, warn: 1, good: 2, info: 3 } as const;

/** What needs this person's attention right now, worked out from the other modules. Nothing is stored except who has seen what. */
export class NotificationService {
  constructor(
    private readonly itineraries: ItinerariesPublicContract,
    private readonly bookings: BookingsPublicContract,
    private readonly leads: LeadsPublicContract,
    private readonly seenRepo: NotificationReadPort,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private async build(actor: Actor): Promise<Omit<NotificationDto, 'read'>[]> {
    const now = this.now();
    const today = istDate(now);
    const out: Omit<NotificationDto, 'read'>[] = [];

    if (can(actor.role, 'itineraries', 'read')) {
      for (const a of await this.itineraries.listAnswers(actor, new Date(now.getTime() - 14 * DAY), 30)) {
        const at = a.at.toISOString();
        if (a.action === 'approved') {
          out.push({
            key: `ia:${a.id}:${a.at.getTime()}`, kind: 'itinerary_approved', tone: 'good', at, link: `/itineraries/${a.id}`,
            title: `${a.customer_name} approved ${a.code}`,
            body: a.option_name ? `Chose “${a.option_name}”. Create the booking next.` : 'Create the booking next.',
          });
        } else {
          out.push({
            key: `ic:${a.id}:${a.at.getTime()}`, kind: 'itinerary_changes', tone: 'warn', at, link: `/itineraries/${a.id}`,
            title: `${a.customer_name} asked for changes on ${a.code}`, body: a.message,
          });
        }
      }
    }

    if (can(actor.role, 'bookings', 'read')) {
      for (const p of await this.bookings.listDuePayments(actor, 3, 30)) {
        const at = `${p.due_date}T00:00:00+05:30`;
        const days = Math.round((Date.parse(`${p.due_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
        if (p.overdue) {
          out.push({
            key: `po:${p.id}:${p.due_date}`, kind: 'payment_overdue', tone: 'danger', at, link: `/bookings/${p.id}`,
            title: `Payment overdue: ${p.code}`, body: `${p.customer_name} owes ${inr(p.due_paise)}, due ${days === -1 ? 'yesterday' : `${-days} days ago`}.`,
          });
        } else {
          out.push({
            key: `pd:${p.id}:${p.due_date}`, kind: 'payment_due', tone: 'warn', at, link: `/bookings/${p.id}`,
            title: `Payment due ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}: ${p.code}`, body: `${p.customer_name}: ${inr(p.due_paise)}.`,
          });
        }
      }
    }

    if (can(actor.role, 'leads', 'read')) {
      const s = await this.leads.summary(actor);
      if (s.follow_ups_overdue > 0) {
        out.push({
          key: `fo:${today}:${s.follow_ups_overdue}`, kind: 'followups_overdue', tone: 'danger', at: `${today}T00:00:00+05:30`, link: '/leads',
          title: `${s.follow_ups_overdue} follow-up${s.follow_ups_overdue > 1 ? 's' : ''} overdue`, body: 'Customers are waiting for a call back.',
        });
      }
      if (s.follow_ups_today > 0) {
        out.push({
          key: `ft:${today}:${s.follow_ups_today}`, kind: 'followups_today', tone: 'warn', at: `${today}T00:00:00+05:30`, link: '/leads',
          title: `${s.follow_ups_today} follow-up${s.follow_ups_today > 1 ? 's' : ''} today`, body: 'Check the leads that are due today.',
        });
      }
    }

    // Problems first, then newest.
    return out.sort((a, b) => rank[a.tone] - rank[b.tone] || (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  }

  async list(actor: Actor): Promise<NotificationsResponse> {
    const items = await this.build(actor);
    const seen = await this.seenRepo.seen(actor.userId, items.map((i) => i.key));
    const full = items.map((i) => ({ ...i, read: seen.has(i.key) }));
    return { items: full, unread: full.filter((i) => !i.read).length };
  }

  async markRead(actor: Actor, input: MarkReadInput): Promise<NotificationsResponse> {
    const keys = 'all' in input ? (await this.build(actor)).map((i) => i.key) : input.keys;
    await this.seenRepo.markSeen(actor.userId, keys);
    return this.list(actor);
  }
}
