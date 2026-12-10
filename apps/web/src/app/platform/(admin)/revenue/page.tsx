'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { AgencyRowDto, RevenueDto } from '@toursaas/contracts';
import { Badge, Card, ErrorNote, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate, rupees } from '@/lib/format';
import { PAYMENT_METHOD_LABEL, lastSeen, planName } from '@/lib/platform';

const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });

export default function RevenuePage() {
  const q = useQuery({ queryKey: ['platform', 'revenue'], queryFn: () => api<RevenueDto>('/platform/revenue') });
  return (
    <>
      <PageHeader
        title="Revenue"
        action={
          <a href="/api/platform/payments-export" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50">
            Download payments (CSV)
          </a>
        }
      />
      {q.isLoading && <p className="text-slate-500">Loading…</p>}
      {q.isError && <ErrorNote message={q.error.message} />}
      {q.data && <Body r={q.data} />}
    </>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone: string }) {
  return (
    <div className={`rounded-xl border border-slate-200 border-l-4 bg-white p-4 shadow-sm ${tone}`}>
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function Body({ r }: { r: RevenueDto }) {
  const max = Math.max(...r.by_month.map((m) => m.paise), 1);
  const change = r.collected.last_month_paise > 0 ? Math.round(((r.collected.this_month_paise - r.collected.last_month_paise) / r.collected.last_month_paise) * 100) : null;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Collected this month" value={rupees(r.collected.this_month_paise)} hint={change === null ? 'Nothing last month to compare' : `${change >= 0 ? '+' : ''}${change}% vs last month`} tone="border-l-green-500" />
        <Stat label="Collected in total" value={rupees(r.collected.total_paise)} hint={`${rupees(r.collected.last_month_paise)} last month`} tone="border-l-blue-500" />
        <Stat label="Paid agencies" value={String(r.paid_agencies.active)} hint="Paid days still running" tone="border-l-violet-500" />
        <Stat label="Days ran out" value={String(r.paid_agencies.lapsed)} hint="Paid before, not renewed" tone="border-l-red-500" />
      </div>

      <Card>
        <h2 className="mb-4 border-b border-slate-200 pb-3 font-semibold text-slate-900">Money received, last 6 months</h2>
        <div className="flex h-48 items-end gap-3">
          {r.by_month.map((m) => (
            <div key={m.month} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-xs font-medium text-slate-600">{m.paise > 0 ? rupees(m.paise) : ''}</span>
              <div className={`w-full max-w-16 rounded-t-md ${m.paise > 0 ? 'bg-brand-600' : 'bg-slate-100'}`} style={{ height: `${Math.max((m.paise / max) * 100, m.paise > 0 ? 4 : 2)}%` }} title={`${monthLabel(m.month)}: ${rupees(m.paise)}`} />
              <span className="text-xs text-slate-500">{monthLabel(m.month)}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <AgencyList title="Renewals due this month" empty="Nobody’s paid days end this month." rows={r.renewals_this_month} tone="amber" badge="Ending" />
        <AgencyList title="Paid days ran out" empty="Nobody has lapsed. All good." rows={r.lapsed} tone="red" badge="Lapsed" />
      </div>

      <Card>
        <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="font-semibold text-slate-900">Recent payments</h2>
          <span className="text-xs text-slate-500">Record a payment on the agency’s page</span>
        </div>
        {r.recent_payments.length === 0 ? (
          <p className="text-sm text-slate-500">No payments yet. Open an agency and use “Record a payment”.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {r.recent_payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <Link href={`/platform/agencies/${p.org_id}`} className="font-medium text-slate-900 hover:underline">{p.org_name}</Link>
                  <p className="text-xs text-slate-500">
                    {planName(p.plan)} +{p.extend_days} days · {PAYMENT_METHOD_LABEL[p.method]}
                    {p.reference ? ` · ${p.reference}` : ''}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-green-700">{rupees(p.amount_paise)}</p>
                  <p className="text-xs text-slate-500">{fmtDate(p.paid_on)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function AgencyList({ title, empty, rows, tone, badge }: { title: string; empty: string; rows: AgencyRowDto[]; tone: 'amber' | 'red'; badge: string }) {
  return (
    <Card>
      <h2 className="mb-4 border-b border-slate-200 pb-3 font-semibold text-slate-900">{title} ({rows.length})</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <div>
                <Link href={`/platform/agencies/${a.id}`} className="font-medium text-slate-900 hover:underline">{a.name}</Link>
                <p className="text-xs text-slate-500">{planName(a.plan)} · last sign-in {lastSeen(a.last_login_at).toLowerCase()}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={tone}>{badge}</Badge>
                <span className="text-slate-600">{fmtDate(a.plan_ends_at)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
