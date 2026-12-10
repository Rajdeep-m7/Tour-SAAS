'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { ITINERARY_STATUSES, type DashboardDto, type LeadListItemDto, type LeadStatus, type Page } from '@toursaas/contracts';
import { Badge, Card, DataTable, EmptyState, ErrorNote, PageHeader, Td, Tr } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate, ITINERARY_STATUS_LABEL, rupees, STATUS_LABEL, STATUS_TONE } from '@/lib/format';
import { useMe } from '@/lib/session';

const OPEN_LEADS: LeadStatus[] = ['new', 'contacted', 'quoted', 'negotiating'];
const PIPELINE: LeadStatus[] = ['new', 'contacted', 'quoted', 'negotiating', 'won', 'lost'];

function Stat({ label, value, sub, href, tone }: { label: string; value: ReactNode; sub?: ReactNode; href: string; tone?: 'red' }) {
  return (
    <Link href={href} className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-brand-300 hover:shadow">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold sm:text-3xl ${tone === 'red' ? 'text-red-700' : 'text-slate-900'}`}>{value}</p>
      {sub && <p className="mt-1 text-sm text-slate-500">{sub}</p>}
    </Link>
  );
}

function Bars({ rows }: { rows: { label: string; n: number; cls: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-3 text-sm">
          <span className="text-slate-600">{r.label}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-slate-100"><span className={`block h-full rounded-full ${r.cls}`} style={{ width: `${(r.n / max) * 100}%` }} /></span>
          <span className="text-right font-semibold text-slate-900">{r.n}</span>
        </li>
      ))}
    </ul>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { data: me } = useMe();
  const q = useQuery({ queryKey: ['dashboard'], queryFn: () => api<DashboardDto>('/dashboard'), refetchOnWindowFocus: true, staleTime: 0 });
  const d = q.data;
  // The five newest leads, only for people whose role may see leads.
  const latest = useQuery({
    queryKey: ['dashboard', 'latest-leads'],
    queryFn: () => api<Page<LeadListItemDto>>('/leads?limit=5&page=1'),
    enabled: !!d?.leads,
    staleTime: 0,
  });
  const b = d?.bookings;
  const openLeads = d?.leads ? OPEN_LEADS.reduce((n, s) => n + d.leads!.by_status[s], 0) : 0;
  const followUps = d?.leads ? d.leads.follow_ups_today + d.leads.follow_ups_overdue : 0;
  const collectedPct = b && b.booked_paise ? Math.min(100, Math.round((b.collected_paise / b.booked_paise) * 100)) : 0;

  return (
    <div className="space-y-5">
      <PageHeader title={`Welcome${me?.user.name ? `, ${me.user.name}` : ''}`} />
      {q.isError && <ErrorNote message={q.error.message} />}
      {q.isLoading && <p className="text-slate-500">Loading…</p>}

      {d && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {d.leads && (
              <Stat
                label="Open leads" value={openLeads} href="/leads"
                sub={followUps > 0 ? <span className={d.leads.follow_ups_overdue ? 'font-medium text-red-700' : 'font-medium text-slate-700'}>{d.leads.follow_ups_overdue > 0 ? `${d.leads.follow_ups_overdue} overdue · ` : ''}{d.leads.follow_ups_today} follow-up{d.leads.follow_ups_today === 1 ? '' : 's'} today</span> : 'No follow-ups due'}
              />
            )}
            {d.itineraries && (
              <Stat
                label="Itineraries" value={d.itineraries.total} href="/itineraries"
                sub={`${d.itineraries.by_status.shared} awaiting customer · ${d.itineraries.by_status.approved} approved`}
              />
            )}
            {b && <Stat label="Active bookings" value={b.confirmed} href="/bookings" sub={`${b.completed} completed`} />}
            {b && (
              <Stat
                label="Overdue payments" value={b.overdue_count} href="/bookings"
                tone={b.overdue_count > 0 ? 'red' : undefined}
                sub={b.overdue_count > 0 ? `${rupees(b.overdue_paise)} held up` : 'All payments on time'}
              />
            )}
          </div>

          {b && (
            <Card>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Collected this month</p>
                  <p className="mt-1 text-3xl font-bold text-slate-900">{rupees(b.collected_this_month_paise)}</p>
                </div>
                <dl className="grid grid-cols-3 gap-6 text-sm">
                  <div><dt className="text-slate-500">Booked</dt><dd className="text-lg font-semibold text-slate-900">{rupees(b.booked_paise)}</dd></div>
                  <div><dt className="text-slate-500">Received</dt><dd className="text-lg font-semibold text-slate-900">{rupees(b.collected_paise)}</dd></div>
                  <div><dt className="text-slate-500">Pending</dt><dd className="text-lg font-semibold text-slate-900">{rupees(b.pending_paise)}</dd></div>
                </dl>
              </div>
              <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={collectedPct} aria-valuemin={0} aria-valuemax={100} aria-label="Share of bookings received">
                <div className="h-full rounded-full bg-brand-600" style={{ width: `${collectedPct}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-slate-500">{collectedPct}% of booked value received</p>
            </Card>
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            {d.leads && (
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-semibold text-slate-900">Latest leads</h2>
                  <Link href="/leads" className="text-sm text-brand-700 hover:underline">All leads</Link>
                </div>
                {latest.isLoading && <p className="text-sm text-slate-500">Loading…</p>}
                {latest.data && latest.data.items.length === 0 && <EmptyState title="No leads yet" hint="New enquiries show up here." />}
                {latest.data && latest.data.items.length > 0 && (
                  <DataTable headers={['Lead', 'Customer', 'Destination', 'Status']} minWidth={440}>
                    {latest.data.items.map((l) => (
                      <Tr key={l.id} onClick={() => router.push(`/leads/${l.id}`)}>
                        <Td className="whitespace-nowrap font-medium text-slate-900">{l.code}</Td>
                        <Td>{l.customer.name}</Td>
                        <Td>{l.destination}</Td>
                        <Td><Badge tone={STATUS_TONE[l.status]}>{STATUS_LABEL[l.status]}</Badge></Td>
                      </Tr>
                    ))}
                  </DataTable>
                )}
              </div>
            )}

            {d.upcoming_tours && (
              <Card>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-semibold text-slate-900">Upcoming tours <span className="text-sm font-normal text-slate-500">· next 30 days</span></h2>
                  <Link href="/bookings" className="text-sm text-brand-700 hover:underline">All bookings</Link>
                </div>
                {d.upcoming_tours.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">No confirmed trips start in the next 30 days.</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {d.upcoming_tours.map((t) => (
                      <li key={t.id}>
                        <Link href={`/bookings/${t.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-slate-50">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">{t.title} <span className="font-normal text-slate-400">· {t.code}</span></p>
                            <p className="truncate text-xs text-slate-500">{t.customer_name} · {t.destination_name} · {fmtDate(t.start_date)}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-semibold text-slate-900">{t.days_to_go === 0 ? 'Today' : t.days_to_go === 1 ? 'Tomorrow' : `in ${t.days_to_go} days`}</p>
                            <p className={`text-xs ${t.balance_paise > 0 ? 'font-medium text-slate-700' : 'text-slate-500'}`}>{t.balance_paise > 0 ? `${rupees(t.balance_paise)} due` : 'Fully paid'}</p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {d.leads && (
              <Card>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-semibold text-slate-900">Lead pipeline</h2>
                  <Link href="/leads" className="text-sm text-brand-700 hover:underline">Open leads</Link>
                </div>
                <Bars rows={PIPELINE.map((s) => ({ label: STATUS_LABEL[s], n: d.leads!.by_status[s], cls: 'bg-brand-600' }))} />
              </Card>
            )}
            {d.itineraries && (
              <Card>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-semibold text-slate-900">Itineraries</h2>
                  <Link href="/itineraries" className="text-sm text-brand-700 hover:underline">All itineraries</Link>
                </div>
                {d.itineraries.total === 0 ? (
                  <EmptyState title="No itineraries yet" hint="Make your first one in about a minute." />
                ) : (
                  <Bars rows={ITINERARY_STATUSES.map((s) => ({ label: ITINERARY_STATUS_LABEL[s] ?? s, n: d.itineraries!.by_status[s], cls: 'bg-brand-600' }))} />
                )}
              </Card>
            )}
          </div>
          <p className="text-xs text-slate-400">{me?.org.name} · {me?.org.plan} plan</p>
        </>
      )}
    </div>
  );
}
