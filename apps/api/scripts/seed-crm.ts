import type { LeadSource, LeadStatus } from '@toursaas/contracts';
import { CustomerModel } from '@/modules/customers/infrastructure/customer.schema';
import { LeadModel } from '@/modules/leads/infrastructure/lead.schema';
import { nextCode } from '@/shared/tenant/sequence';
import { withTenant } from '@/shared/tenant/context';

const DAY = 86_400_000;
const days = (n: number) => new Date(Date.now() + n * DAY);
const dateOnly = (n: number) => days(n).toISOString().slice(0, 10);
/** A follow-up later today (IST-safe: always within the next few hours). */
const laterToday = () => new Date(Date.now() + 2 * 3_600_000);

interface DemoLead {
  who: string; // key in CUSTOMERS
  destination: string;
  nights: number;
  adults: number;
  children: number;
  budget: number; // rupees
  travelInDays: number;
  source: LeadSource;
  status: LeadStatus;
  assignee: string | null; // phone of the team member
  followUp: Date | null;
  lostReason?: string;
  ageDays: number;
  notes?: string[];
}

interface Demo {
  customers: Record<string, { name: string; phone: string; city: string; email?: string }>;
  leads: DemoLead[];
}

const HIMALAYA: Demo = {
  customers: {
    asha: { name: 'Asha Rao', phone: '+919811100001', city: 'Pune', email: 'asha.rao@example.com' },
    bimal: { name: 'Bimal Roy', phone: '+919811100002', city: 'Kolkata' },
    chitra: { name: 'Chitra Iyer', phone: '+919811100003', city: 'Chennai', email: 'chitra.iyer@example.com' },
    deepak: { name: 'Deepak Verma', phone: '+919811100004', city: 'Delhi' },
    esha: { name: 'Esha Kapoor', phone: '+919811100005', city: 'Mumbai' },
    farhan: { name: 'Farhan Sheikh', phone: '+919811100006', city: 'Hyderabad' },
    gita: { name: 'Gita Menon', phone: '+919811100007', city: 'Kochi' },
    harsh: { name: 'Harsh Patel', phone: '+919811100008', city: 'Ahmedabad' },
  },
  leads: [
    { who: 'asha', destination: 'Sikkim', nights: 6, adults: 2, children: 1, budget: 90000, travelInDays: 45, source: 'website', status: 'new', assignee: '+919000000003', followUp: laterToday(), ageDays: 0, notes: ['Enquired on the website. Wants Gangtok and Pelling.'] },
    { who: 'bimal', destination: 'Darjeeling', nights: 4, adults: 2, children: 0, budget: 45000, travelInDays: 30, source: 'phone', status: 'contacted', assignee: '+919000000003', followUp: days(-2), ageDays: 3, notes: ['Called. Wants a hill station, quiet, 3-star hotel.', 'Asked to call back after Monday.'] },
    { who: 'chitra', destination: 'Kerala', nights: 5, adults: 4, children: 0, budget: 160000, travelInDays: 60, source: 'referral', status: 'quoted', assignee: '+919000000002', followUp: days(2), ageDays: 6, notes: ['Group of 4 friends. Houseboat is a must.', 'Quote sent on WhatsApp.'] },
    { who: 'deepak', destination: 'Ladakh', nights: 7, adults: 2, children: 0, budget: 140000, travelInDays: 90, source: 'walk_in', status: 'negotiating', assignee: '+919000000001', followUp: days(1), ageDays: 9, notes: ['Walked in. Honeymoon trip.', 'Asking for a 10% discount.'] },
    { who: 'esha', destination: 'Goa', nights: 3, adults: 2, children: 2, budget: 60000, travelInDays: 20, source: 'whatsapp', status: 'won', assignee: '+919000000003', followUp: null, ageDays: 14, notes: ['Advance received.'] },
    { who: 'farhan', destination: 'Andaman', nights: 5, adults: 2, children: 0, budget: 120000, travelInDays: 75, source: 'facebook', status: 'lost', assignee: '+919000000002', followUp: null, lostReason: 'Went with another agency', ageDays: 12, notes: ['Compared with two others; chose the cheapest.'] },
    { who: 'gita', destination: 'Sikkim', nights: 5, adults: 3, children: 0, budget: 85000, travelInDays: 50, source: 'referral', status: 'new', assignee: null, followUp: days(-1), ageDays: 1 },
    { who: 'harsh', destination: 'Manali', nights: 4, adults: 2, children: 1, budget: 55000, travelInDays: 25, source: 'website', status: 'contacted', assignee: '+919000000003', followUp: laterToday(), ageDays: 2, notes: ['Prefers a Volvo from Delhi.'] },
    { who: 'asha', destination: 'Andaman', nights: 6, adults: 2, children: 1, budget: 130000, travelInDays: 120, source: 'phone', status: 'quoted', assignee: '+919000000003', followUp: days(4), ageDays: 5 },
    { who: 'bimal', destination: 'Bhutan', nights: 6, adults: 2, children: 0, budget: 150000, travelInDays: 100, source: 'walk_in', status: 'new', assignee: '+919000000002', followUp: days(3), ageDays: 0 },
    { who: 'chitra', destination: 'Rajasthan', nights: 7, adults: 4, children: 0, budget: 220000, travelInDays: 150, source: 'whatsapp', status: 'won', assignee: '+919000000001', followUp: null, ageDays: 20, notes: ['Confirmed. Booking to be created.'] },
    { who: 'deepak', destination: 'Meghalaya', nights: 5, adults: 2, children: 0, budget: 70000, travelInDays: 40, source: 'facebook', status: 'lost', assignee: '+919000000003', followUp: null, lostReason: 'Too expensive', ageDays: 18 },
  ],
};

const COASTAL: Demo = {
  customers: {
    isha: { name: 'Isha Nair', phone: '+919822200001', city: 'Bengaluru' },
    jay: { name: 'Jay Shah', phone: '+919822200002', city: 'Surat' },
  },
  leads: [
    { who: 'isha', destination: 'Goa', nights: 4, adults: 2, children: 0, budget: 50000, travelInDays: 30, source: 'website', status: 'new', assignee: '+919000000006', followUp: laterToday(), ageDays: 0 },
    { who: 'jay', destination: 'Gokarna', nights: 3, adults: 4, children: 0, budget: 60000, travelInDays: 45, source: 'phone', status: 'quoted', assignee: '+919000000003', followUp: days(2), ageDays: 4 },
  ],
};

export const CRM_DEMOS: Record<string, Demo> = { 'Himalaya Escapes': HIMALAYA, 'Coastal Holidays': COASTAL };

/** Fills one agency with customers and a spread of leads. `userIds` maps phone to user id. */
export async function seedCrm(
  orgId: string,
  agencyName: string,
  userIds: Map<string, string>,
  ownerUserId: string,
): Promise<void> {
  const demo = CRM_DEMOS[agencyName];
  if (!demo) return;
  await withTenant(orgId, async () => {
    const customerIds = new Map<string, string>();
    for (const [key, c] of Object.entries(demo.customers)) {
      const doc = await CustomerModel.create({ name: c.name, phone_e164: c.phone, city: c.city, email: c.email ?? '' });
      customerIds.set(key, doc.id as string);
    }
    const owner = ownerUserId;
    // Oldest first, so the lead codes read in the order the enquiries came in.
    for (const l of [...demo.leads].sort((a, b) => b.ageDays - a.ageDays)) {
      const created = days(-l.ageDays);
      const assignedTo = l.assignee ? userIds.get(l.assignee) ?? null : null;
      const notes = (l.notes ?? []).map((text, i) => ({
        kind: 'note' as const,
        text,
        by_name: 'Demo user',
        at: new Date(created.getTime() + (i + 1) * 3_600_000),
      }));
      if (l.status !== 'new') {
        notes.push({ kind: 'status' as const, text: `Status: new → ${l.status}`, by_name: 'Demo user', at: new Date(created.getTime() + 5 * 3_600_000) });
      }
      await LeadModel.create({
        code: await nextCode('lead', 'L'),
        customer_id: customerIds.get(l.who),
        destination: l.destination,
        nights: l.nights,
        adults: l.adults,
        children: l.children,
        budget_paise: l.budget * 100,
        travel_date: dateOnly(l.travelInDays),
        source: l.source,
        status: l.status,
        lost_reason: l.lostReason ?? '',
        assigned_to: assignedTo,
        next_follow_up_at: l.followUp,
        created_by: assignedTo ?? owner,
        notes,
        createdAt: created,
        updatedAt: created,
      });
    }
  });
}
