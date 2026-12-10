'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ITINERARY_STATUSES, type ItineraryListItemDto, type Page } from '@toursaas/contracts';
import { Badge, Button, EmptyState, ErrorNote, PageHeader, Pager } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate, ITINERARY_STATUS_LABEL, ITINERARY_STATUS_TONE, rupees } from '@/lib/format';
import { useMe } from '@/lib/session';

const LIMIT = 20;

export default function ItinerariesPage() {
  const router = useRouter();
  const { allowed } = useMe();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const params = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
  if (q) params.set('q', q);
  if (status) params.set('status', status);
  const list = useQuery({
    queryKey: ['itineraries', params.toString()],
    queryFn: () => api<Page<ItineraryListItemDto>>(`/itineraries?${params}`),
    placeholderData: keepPreviousData,
  });
  const canAdd = allowed('itineraries', 'add');

  return (
    <>
      <PageHeader title="Itineraries" action={canAdd && <Link href="/itineraries/new" className="inline-flex min-h-10 items-center rounded-lg bg-brand-700 px-4 text-sm font-medium text-white hover:bg-brand-800">+ New itinerary</Link>} />
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search code, trip or customer" aria-label="Search itineraries"
          className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200 sm:max-w-sm" />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status" className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
          <option value="">All statuses</option>
          {ITINERARY_STATUSES.map((s) => <option key={s} value={s}>{ITINERARY_STATUS_LABEL[s]}</option>)}
        </select>
      </div>
      {list.isError && <ErrorNote message={list.error.message} />}
      {list.isLoading && <p className="text-slate-500">Loading…</p>}
      {list.data && list.data.items.length === 0 && (
        <EmptyState title={q || status ? 'Nothing matches' : 'No itineraries yet'} hint={q || status ? undefined : 'Make your first one in about a minute.'}
          action={!q && !status && canAdd && <Button onClick={() => router.push('/itineraries/new')}>+ New itinerary</Button>} />
      )}
      {list.data && list.data.items.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[51rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-sm font-semibold text-slate-800">
              <tr>{['Code', 'Trip', 'Customer', 'Destination', 'Travel date', 'Nights', 'Price from', 'Status', 'Created'].map((h) => <th key={h} className="whitespace-nowrap px-4 py-2.5">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {list.data.items.map((i) => (
                <tr key={i.id} onClick={() => router.push(`/itineraries/${i.id}`)} className="cursor-pointer hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">{i.code}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{i.title}</td>
                  <td className="px-4 py-3"><p className="text-slate-900">{i.customer_name}</p><p className="text-xs text-slate-500">{i.customer_phone}</p></td>
                  <td className="px-4 py-3 text-slate-700">{i.destination_name}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-700">{fmtDate(i.start_date)}</td>
                  <td className="px-4 py-3 text-slate-700">{i.nights}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-900">{rupees(i.from_paise)}</td>
                  <td className="px-4 py-3"><Badge tone={ITINERARY_STATUS_TONE[i.status]}>{ITINERARY_STATUS_LABEL[i.status]}</Badge></td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">{fmtDate(i.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.data && <Pager page={page} limit={LIMIT} total={list.data.total} onPage={setPage} />}
    </>
  );
}
