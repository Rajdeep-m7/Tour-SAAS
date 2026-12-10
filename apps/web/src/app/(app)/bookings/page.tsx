'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BOOKING_STATUSES, PAYMENT_FILTERS, type BookingListItemDto, type Page } from '@toursaas/contracts';
import { DatePicker, RANGE_BTN } from '@/components/DatePicker';
import { Badge, EmptyState, ErrorNote, PageHeader, Pager } from '@/components/ui';
import { api } from '@/lib/api';
import { BOOKING_STATUS_LABEL, BOOKING_STATUS_TONE, fmtDate, PAYMENT_STATUS_LABEL, PAYMENT_STATUS_TONE, rupees } from '@/lib/format';

const LIMIT = 20;
const selectCls = 'min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200';

export default function BookingsPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [f, setF] = useState({ status: '', payment: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);
  const set = (k: keyof typeof f) => (v: string) => { setF((cur) => ({ ...cur, [k]: v })); setPage(1); };

  const params = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
  if (q) params.set('q', q);
  for (const [k, v] of Object.entries(f)) if (v) params.set(k, v);
  const list = useQuery({
    queryKey: ['bookings', params.toString()],
    queryFn: () => api<Page<BookingListItemDto>>(`/bookings?${params}`),
    placeholderData: keepPreviousData,
  });
  const filtered = !!q || Object.values(f).some(Boolean);

  return (
    <>
      <PageHeader title="Bookings" />
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search code, trip or customer" aria-label="Search bookings"
          className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200 sm:max-w-sm" />
        <select value={f.status} onChange={(e) => set('status')(e.target.value)} aria-label="Booking status" className={selectCls}>
          <option value="">All bookings</option>
          {BOOKING_STATUSES.map((s) => <option key={s} value={s}>{BOOKING_STATUS_LABEL[s]}</option>)}
        </select>
        <select value={f.payment} onChange={(e) => set('payment')(e.target.value)} aria-label="Payment status" className={selectCls}>
          <option value="">Any payment</option>
          {PAYMENT_FILTERS.map((s) => <option key={s} value={s}>{PAYMENT_STATUS_LABEL[s]}</option>)}
        </select>
        <div className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-600">
          <span className="pl-1">Travel</span>
          <DatePicker value={f.from} max={f.to || undefined} onChange={set('from')} aria-label="Travel from" placeholder="From" className={RANGE_BTN} />
          <span className="text-slate-400">–</span>
          <DatePicker value={f.to} min={f.from || undefined} onChange={set('to')} aria-label="Travel to" placeholder="To" className={RANGE_BTN} />
        </div>
        {filtered && (
          <button type="button" className="text-sm text-brand-700 hover:underline" onClick={() => { setSearch(''); setF({ status: '', payment: '', from: '', to: '' }); setPage(1); }}>Clear filters</button>
        )}
      </div>
      {list.isError && <ErrorNote message={list.error.message} />}
      {list.isLoading && <p className="text-slate-500">Loading…</p>}
      {list.data && list.data.items.length === 0 && (
        <EmptyState
          title={filtered ? 'Nothing matches' : 'No bookings yet'}
          hint={filtered ? 'Try clearing a filter.' : 'Once a customer approves an itinerary, open it and press “Create booking”.'}
        />
      )}
      {list.data && list.data.items.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[56rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-sm font-semibold text-slate-800">
              <tr>{['Booking', 'Trip', 'Customer', 'Travel date', 'Total', 'Paid', 'Balance', 'Next payment', 'Status'].map((h) => <th key={h} className="whitespace-nowrap px-4 py-2.5">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {list.data.items.map((b) => (
                <tr key={b.id} onClick={() => router.push(`/bookings/${b.id}`)} className="cursor-pointer hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">{b.code}</td>
                  <td className="px-4 py-3"><p className="font-medium text-slate-900">{b.title}</p><p className="text-xs text-slate-500">{b.destination_name}</p></td>
                  <td className="px-4 py-3"><p className="text-slate-900">{b.customer_name}</p><p className="text-xs text-slate-500">{b.customer_phone}</p></td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-700">{fmtDate(b.start_date)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-900">{rupees(b.total_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-700">{rupees(b.paid_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">{rupees(b.balance_paise)}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {b.next_due_date ? <span className={b.overdue ? 'font-medium text-red-700' : 'text-slate-600'}>{fmtDate(b.next_due_date)}{b.overdue && ' · overdue'}</span> : <span className="text-slate-400">—</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={BOOKING_STATUS_TONE[b.status]}>{BOOKING_STATUS_LABEL[b.status]}</Badge>
                      {b.status !== 'cancelled' && <Badge tone={b.overdue ? 'red' : PAYMENT_STATUS_TONE[b.payment_status]}>{b.overdue ? 'Overdue' : PAYMENT_STATUS_LABEL[b.payment_status]}</Badge>}
                    </div>
                  </td>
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
