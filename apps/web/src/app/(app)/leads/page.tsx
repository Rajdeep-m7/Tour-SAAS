'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LEAD_SOURCES, LEAD_STATUSES, OPEN_STATUSES, type LeadListItemDto, type LeadSummaryDto, type Page } from '@toursaas/contracts';
import { AddLeadForm } from '@/components/AddLeadForm';
import { PhoneIcon, WhatsAppIcon } from '@/components/ContactIcons';
import { DatePicker, RANGE_BTN } from '@/components/DatePicker';
import { Modal } from '@/components/Modal';
import { Badge, Button, Card, EmptyState, ErrorNote, PageHeader, Pager } from '@/components/ui';
import { api } from '@/lib/api';
import { followUpLabel, fmtDate, rupees, SOURCE_LABEL, STATUS_LABEL, STATUS_TONE } from '@/lib/format';
import { useTeam } from '@/lib/hooks';
import { useMe } from '@/lib/session';

type Tab = 'open' | (typeof LEAD_STATUSES)[number];
type Due = '' | 'today' | 'overdue';
const LIMIT = 20;

function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function LeadsPage() {
  const router = useRouter();
  const { allowed } = useMe();
  const [tab, setTab] = useState<Tab>('open');
  const [due, setDue] = useState<Due>('');
  // "" = anyone, "me", "none" = unassigned, or a person's id
  const [assigned, setAssigned] = useState('');
  const [source, setSource] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const { members, canSee: canSeeTeam } = useTeam();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  // Arrive from the top bar: ?q= pre-fills the search, ?add=1 opens the form.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("q")) setSearch(p.get("q")!);
    if (p.get("add")) setAdding(true);
  }, []);
  const q = useDebounced(search.trim());

  const summary = useQuery({ queryKey: ['lead-summary'], queryFn: () => api<LeadSummaryDto>('/leads/summary') });

  const params = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
  if (!due) params.set('status', tab);
  else params.set('followup', due);
  if (assigned) params.set('assigned', assigned);
  if (source) params.set('source', source);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const filtering = !!(q || assigned || source || from || to || due);
  const reset = () => {
    setSearch('');
    setAssigned('');
    setSource('');
    setFrom('');
    setTo('');
    setDue('');
    setPage(1);
  };
  if (q) params.set('q', q);

  const list = useQuery({
    queryKey: ['leads', params.toString()],
    queryFn: () => api<Page<LeadListItemDto>>(`/leads?${params}`),
    placeholderData: keepPreviousData,
  });

  const counts = summary.data?.by_status;
  const openCount = counts ? OPEN_STATUSES.reduce((n, s) => n + counts[s], 0) : null;
  const tabs: { key: Tab; label: string; count: number | null }[] = [
    { key: 'open', label: 'Open', count: openCount },
    ...LEAD_STATUSES.map((s) => ({ key: s as Tab, label: STATUS_LABEL[s], count: counts ? counts[s] : null })),
  ];

  const pick = (t: Tab) => {
    setTab(t);
    setDue('');
    setPage(1);
  };

  return (
    <>
      <PageHeader title="Leads" action={allowed('leads', 'add') && <Button onClick={() => setAdding(true)}>+ Add lead</Button>} />

      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3">
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search name, number, place or code"
          aria-label="Search leads"
          className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200 sm:max-w-sm"
        />
        <select value={tab} onChange={(e) => pick(e.target.value as Tab)} aria-label="Status" className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200">
          {tabs.map((t) => <option key={t.key} value={t.key}>{t.label}{t.count !== null ? ` (${t.count})` : ''}</option>)}
        </select>
        {(['today', 'overdue'] as const).map((d) => {
          const n = d === 'today' ? summary.data?.follow_ups_today : summary.data?.follow_ups_overdue;
          const active = due === d;
          return (
            <button
              key={d}
              onClick={() => {
                setDue(active ? '' : d);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-2 text-sm font-medium ring-1 ${
                active
                  ? d === 'overdue'
                    ? 'bg-slate-900 text-white ring-slate-900'
                    : 'bg-slate-900 text-white ring-slate-900'
                  : d === 'overdue' && n
                    ? 'bg-white text-red-700 ring-red-300'
                    : 'bg-white text-slate-700 ring-slate-200 hover:bg-brand-50'
              }`}
            >
              {d === 'today' ? 'Follow up today' : 'Overdue'}
              {n !== undefined && <span className="ml-1.5 text-xs opacity-80">{n}</span>}
            </button>
          );
        })}
        <select value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }} aria-label="Source" className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200">
          <option value="">All sources</option>
          {LEAD_SOURCES.map((x) => <option key={x} value={x}>{SOURCE_LABEL[x]}</option>)}
        </select>
        <select value={assigned} onChange={(e) => { setAssigned(e.target.value); setPage(1); }} aria-label="Assigned to" className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200">
          <option value="">Everyone</option>
          <option value="me">Mine</option>
          {canSeeTeam && <option value="none">Not assigned</option>}
          {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.name ?? m.phone}</option>)}
        </select>
        <div className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 text-sm">
          <span className="text-slate-500">Received</span>
          <DatePicker value={from} max={to || undefined} onChange={(v) => { setFrom(v); setPage(1); }} aria-label="From date" placeholder="From" className={RANGE_BTN} />
          <span className="text-slate-400">–</span>
          <DatePicker value={to} min={from || undefined} onChange={(v) => { setTo(v); setPage(1); }} aria-label="To date" placeholder="To" className={RANGE_BTN} />
        </div>
        {filtering && <button type="button" onClick={reset} className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200">✕ Reset</button>}
      </div>

      {list.isError && <ErrorNote message={list.error.message} />}
      {list.isLoading && <p className="text-slate-500">Loading…</p>}
      {list.data && list.data.items.length === 0 && (
        <EmptyState
          title={q ? 'No leads match your search' : due ? 'Nothing to follow up here' : 'No leads here yet'}
          hint={q || due ? undefined : 'Add your first enquiry and it shows up in this list.'}
          action={!q && !due && allowed('leads', 'add') ? <Button onClick={() => setAdding(true)}>+ Add lead</Button> : undefined}
        />
      )}

      {list.data && list.data.items.length > 0 && (
        <>
          {/* Table on wide screens */}
          <div className="hidden rounded-lg border border-slate-200 bg-white xl:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-sm font-semibold text-slate-800">
                <tr>
                  {['Lead ID', 'Customer', 'Source', 'Destination', 'Travel date', 'Guests', 'Budget', 'Follow-up', 'Status', 'Assigned to', 'Action'].map((h) => (
                    <th key={h} className={`px-3 py-2.5 ${h === 'Action' ? 'text-right' : ''}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {list.data.items.map((l) => {
                  const fu = l.status === 'won' || l.status === 'lost' ? null : followUpLabel(l.next_follow_up_at);
                  const guests = l.adults + l.children;
                  return (
                    <tr key={l.id} onClick={() => router.push(`/leads/${l.id}`)} className="cursor-pointer hover:bg-slate-50">
                      <td className="px-3 py-3">
                        <p className="whitespace-nowrap font-medium text-slate-900">{l.code}</p>
                        <p className="text-xs text-slate-500">{fmtDate(l.created_at)}</p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-slate-900">{l.customer.name}</p>
                        <p className="text-xs text-slate-500">{l.customer.phone}</p>
                      </td>
                      <td className="px-3 py-3 text-slate-700">{SOURCE_LABEL[l.source]}</td>
                      <td className="px-3 py-3">
                        <p className="text-slate-900">{l.destination}</p>
                        {l.nights && <p className="text-xs text-slate-500">{l.nights} nights</p>}
                      </td>
                      <td className="px-3 py-3 text-slate-700">{fmtDate(l.travel_date)}</td>
                      <td className="px-3 py-3 text-slate-700">{guests}</td>
                      <td className="px-3 py-3 text-slate-700">{rupees(l.budget_paise)}</td>
                      <td className="px-3 py-3">{fu ? <Badge tone={fu.tone}>{fu.text}</Badge> : <span className="text-slate-400">—</span>}</td>
                      <td className="px-3 py-3"><Badge tone={STATUS_TONE[l.status]}>{STATUS_LABEL[l.status]}</Badge></td>
                      <td className="px-3 py-3 text-slate-700">{l.assigned_to?.name ?? <span className="text-slate-400">Not assigned</span>}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <a href={`tel:${l.customer.phone}`} aria-label="Call" title="Call" className="inline-flex rounded-md p-1.5 text-slate-700 hover:bg-slate-100"><PhoneIcon /></a>
                        <a href={`https://wa.me/${l.customer.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" aria-label="WhatsApp" title="WhatsApp" className="inline-flex rounded-md p-1.5 text-green-600 hover:bg-green-50"><WhatsAppIcon /></a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* Cards on phones, tablets and narrow laptops */}
          <Card className="divide-y divide-slate-100 p-0 xl:hidden">
          {list.data.items.map((l) => {
            const fu = l.status === 'won' || l.status === 'lost' ? null : followUpLabel(l.next_follow_up_at);
            return (
              <Link key={l.id} href={`/leads/${l.id}`} className="block px-4 py-3 hover:bg-brand-50/50 sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {l.customer.name} <span className="font-normal text-slate-400">· {l.code}</span>
                    </p>
                    <p className="text-sm text-slate-600">
                      {l.destination}
                      {l.nights ? `, ${l.nights} nights` : ''} · {l.adults + l.children} traveller{l.adults + l.children === 1 ? '' : 's'}
                      {l.travel_date ? ` · ${fmtDate(l.travel_date)}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {fu && <Badge tone={fu.tone}>{fu.text}</Badge>}
                    <Badge tone={STATUS_TONE[l.status]}>{STATUS_LABEL[l.status]}</Badge>
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {l.budget_paise !== null && <>Budget {rupees(l.budget_paise)} · </>}
                  {l.assigned_to ? `With ${l.assigned_to.name}` : 'Not assigned'}
                </p>
              </Link>
            );
          })}
          </Card>
        </>
      )}

      {list.data && <Pager page={page} limit={LIMIT} total={list.data.total} onPage={setPage} />}

      {adding && (
        <Modal title="Add lead" onClose={() => setAdding(false)}>
          <AddLeadForm
            onDone={(lead) => {
              setAdding(false);
              router.push(`/leads/${lead.id}`);
            }}
          />
        </Modal>
      )}
    </>
  );
}
