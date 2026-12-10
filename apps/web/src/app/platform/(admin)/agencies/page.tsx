'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { AGENCY_SORTS, AGENCY_STATUSES, PLAN_KEYS, type AgenciesPage } from '@toursaas/contracts';
import { Badge, DataTable, EmptyState, ErrorNote, PageHeader, Pager, Td, Tr } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/format';
import { AGENCY_STATUS_LABEL, AGENCY_STATUS_TONE, lastSeen, lastSeenTone, planName } from '@/lib/platform';

const LIMIT = 20;
const selectCls = 'min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200';
const SORT_LABEL = { newest: 'Newest first', name: 'Name A–Z', ends_soon: 'Paid days ending soonest' } as const;
const WINDOWS = [7, 14, 30, 60];

export default function AgenciesPageWrapper() {
  return (
    <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
      <Agencies />
    </Suspense>
  );
}

function Agencies() {
  const router = useRouter();
  const sp = useSearchParams();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState(sp.get('status') ?? '');
  const [plan, setPlan] = useState(sp.get('plan') ?? '');
  const [ending, setEnding] = useState(sp.get('ending_in_days') ?? '');
  const [sort, setSort] = useState(sp.get('sort') ?? 'newest');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const params = new URLSearchParams({ page: String(page), limit: String(LIMIT), sort });
  if (q) params.set('q', q);
  if (status) params.set('status', status);
  if (plan) params.set('plan', plan);
  if (ending) params.set('ending_in_days', ending);
  // The download follows the filters on screen, but not the page.
  const exportParams = new URLSearchParams(params);
  exportParams.delete('page');
  exportParams.delete('limit');
  const list = useQuery({
    queryKey: ['platform', 'agencies', q, status, plan, ending, sort, page],
    queryFn: () => api<AgenciesPage>(`/platform/agencies?${params}`),
    placeholderData: keepPreviousData,
  });
  const filtered = !!q || !!status || !!plan || !!ending;
  const pick = (set: (v: string) => void) => (e: { target: { value: string } }) => { set(e.target.value); setPage(1); };

  return (
    <>
      <PageHeader
        title="Agencies"
        action={
          <a href={`/api/platform/agencies-export?${exportParams}`} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50">
            Download list (CSV)
          </a>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search agency name"
          aria-label="Search agencies"
          className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200 sm:max-w-xs"
        />
        <select value={status} onChange={pick(setStatus)} aria-label="Status" className={selectCls}>
          <option value="">All statuses</option>
          {AGENCY_STATUSES.map((s) => <option key={s} value={s}>{AGENCY_STATUS_LABEL[s]}</option>)}
        </select>
        <select value={plan} onChange={pick(setPlan)} aria-label="Plan" className={selectCls}>
          <option value="">All plans</option>
          {PLAN_KEYS.map((p) => <option key={p} value={p}>{planName(p)}</option>)}
        </select>
        <select value={ending} onChange={pick(setEnding)} aria-label="Paid days ending" className={selectCls}>
          <option value="">Any end date</option>
          {WINDOWS.map((d) => <option key={d} value={d}>Paid days end in {d} days</option>)}
        </select>
        <select value={sort} onChange={pick(setSort)} aria-label="Sort" className={selectCls}>
          {AGENCY_SORTS.map((s) => <option key={s} value={s}>{SORT_LABEL[s]}</option>)}
        </select>
        {filtered && (
          <button type="button" className="text-sm text-brand-700 hover:underline" onClick={() => { setSearch(''); setQ(''); setStatus(''); setPlan(''); setEnding(''); setPage(1); }}>
            Clear filters
          </button>
        )}
      </div>

      {list.isError && <ErrorNote message={list.error.message} />}
      {list.isLoading && <p className="text-slate-500">Loading…</p>}
      {list.data && list.data.items.length === 0 && (
        <EmptyState title={filtered ? 'No agency matches' : 'No agencies yet'} hint={filtered ? 'Try clearing a filter.' : 'Agencies appear here when someone signs up.'} />
      )}
      {list.data && list.data.items.length > 0 && (
        <DataTable headers={['Agency', 'Plan', 'Plan ends', 'Members', 'Last sign-in', 'Status', 'Joined']} minWidth={820}>
          {list.data.items.map((a) => (
            <Tr key={a.id} onClick={() => router.push(`/platform/agencies/${a.id}`)}>
              <Td className="font-medium text-slate-900">{a.name}</Td>
              <Td>
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  {planName(a.plan)}
                  {a.plan_expired && <Badge tone="amber">Days ran out</Badge>}
                </span>
              </Td>
              <Td className="whitespace-nowrap">{a.plan === 'free' ? '—' : fmtDate(a.plan_ends_at)}</Td>
              <Td>{a.members}</Td>
              <Td className="whitespace-nowrap"><Badge tone={lastSeenTone(a.last_login_at)}>{lastSeen(a.last_login_at)}</Badge></Td>
              <Td><Badge tone={AGENCY_STATUS_TONE[a.status]}>{AGENCY_STATUS_LABEL[a.status]}</Badge></Td>
              <Td className="whitespace-nowrap">{fmtDate(a.created_at)}</Td>
            </Tr>
          ))}
        </DataTable>
      )}
      {list.data && <Pager page={page} limit={LIMIT} total={list.data.total} onPage={setPage} />}
    </>
  );
}
