'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PLAN_KEYS, type AgencyRowDto, type PlatformOverviewDto } from '@toursaas/contracts';
import { Badge, Card, ErrorNote, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { AUDIT_ACTION_LABEL, AUDIT_ACTION_TONE, planName } from '@/lib/platform';

const PLAN_BAR: Record<string, string> = { free: 'bg-slate-400', individual: 'bg-blue-500', enterprise: 'bg-violet-500' };

export default function OverviewPage() {
  const q = useQuery({ queryKey: ['platform', 'overview'], queryFn: () => api<PlatformOverviewDto>('/platform/overview') });

  return (
    <>
      <PageHeader title="Overview" />
      {q.isLoading && <p className="text-slate-500">Loading…</p>}
      {q.isError && <ErrorNote message={q.error.message} />}
      {q.data && <Body o={q.data} />}
    </>
  );
}

function Stat({ label, value, hint, href, tone }: { label: string; value: number; hint?: string; href?: string; tone?: string }) {
  const body = (
    <div className={`h-full rounded-xl border border-slate-200 border-l-4 bg-white p-4 shadow-sm ${tone ?? 'border-l-slate-300'} ${href ? 'transition-shadow hover:shadow-md' : ''}`}>
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

function Body({ o }: { o: PlatformOverviewDto }) {
  const router = useRouter();
  const total = Math.max(o.agencies.total, 1);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Agencies" value={o.agencies.total} hint={`${o.agencies.active} active`} href="/platform/agencies" tone="border-l-blue-500" />
        <Stat label="Suspended" value={o.agencies.suspended} hint="Cannot use the app" href="/platform/agencies?status=suspended" tone="border-l-red-500" />
        <Stat label="People" value={o.people} hint="Active, across all agencies" tone="border-l-green-500" />
        <Stat label="New in 30 days" value={o.new_last_30_days} hint={`${o.new_last_7_days} in the last 7 days`} href="/platform/agencies?sort=newest" tone="border-l-amber-500" />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <h2 className="mb-4 border-b border-slate-200 pb-3 font-semibold text-slate-900">Agencies by plan</h2>
          <ul className="space-y-4">
            {PLAN_KEYS.map((p) => (
              <li key={p}>
                <Link href={`/platform/agencies?plan=${p}`} className="block">
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-medium text-slate-800">{planName(p)}</span>
                    <span className="text-slate-600">{o.by_plan[p]}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${PLAN_BAR[p]}`} style={{ width: `${(o.by_plan[p] / total) * 100}%` }} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="font-semibold text-slate-900">Needs a nudge</h2>
            <Link href="/platform/agencies?ending_in_days=14&sort=ends_soon" className="text-sm text-brand-700 hover:underline">See all</Link>
          </div>
          {o.ran_out.length === 0 && o.ending_soon.length === 0 ? (
            <p className="text-sm text-slate-500">Nobody’s paid days are ending soon. All good.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {o.ran_out.map((a) => <NudgeRow key={a.id} a={a} onOpen={() => router.push(`/platform/agencies/${a.id}`)} />)}
              {o.ending_soon.map((a) => <NudgeRow key={a.id} a={a} onOpen={() => router.push(`/platform/agencies/${a.id}`)} />)}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="font-semibold text-slate-900">Recent activity</h2>
          <Link href="/platform/audit" className="text-sm text-brand-700 hover:underline">Full log</Link>
        </div>
        {o.recent_activity.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing yet. Changes you make to agencies appear here.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {o.recent_activity.map((e) => (
              <li key={e.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
                <p className="flex flex-wrap items-center gap-2 text-slate-900">
                  <Badge tone={AUDIT_ACTION_TONE[e.action]}>{AUDIT_ACTION_LABEL[e.action]}</Badge>
                  <Link href={`/platform/agencies/${e.org_id}`} className="font-medium hover:underline">{e.org_name}</Link>
                  <span className="text-slate-600">{e.summary}</span>
                </p>
                <p className="text-xs text-slate-500">{fmtDateTime(e.at)} · {e.by}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function NudgeRow({ a, onOpen }: { a: AgencyRowDto; onOpen: () => void }) {
  return (
    <li className="flex cursor-pointer flex-wrap items-center justify-between gap-2 py-3 text-sm hover:bg-slate-50" onClick={onOpen}>
      <div>
        <p className="font-medium text-slate-900">{a.name}</p>
        <p className="text-xs text-slate-500">{planName(a.plan)} · {a.members} member{a.members === 1 ? '' : 's'}</p>
      </div>
      <div className="flex items-center gap-2">
        <Badge tone={a.plan_expired ? 'red' : 'amber'}>{a.plan_expired ? 'Days ran out' : 'Ending soon'}</Badge>
        <span className="text-slate-600">{fmtDate(a.plan_ends_at)}</span>
      </div>
    </li>
  );
}
