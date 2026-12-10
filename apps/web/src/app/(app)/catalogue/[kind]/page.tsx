'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { notFound, useParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  VEHICLE_KINDS, type ActivityDto, type DestinationDto, type HotelDto, type Page, type RouteDto, type VehicleDto,
} from '@toursaas/contracts';
import { ActivityForm, DestinationForm, HotelForm, RouteForm, VehicleForm } from '@/components/catalogue/forms';
import { KindIcon } from '@/components/catalogue/KindIcon';
import { useDestinations, useVehicles, type Kind } from '@/components/catalogue/shared';
import { Badge, Button, DataTable, EmptyState, ErrorNote, PageHeader, Pager, Td, Tr } from '@/components/ui';
import { api } from '@/lib/api';
import { rupees } from '@/lib/format';
import { useMe } from '@/lib/session';

const LIMIT = 30;

/** Filters shown per kind. Each one is sent to the API as a query parameter of the same key. */
type FilterKey = 'active' | 'destination_id' | 'star' | 'town' | 'kind' | 'ac' | 'peak' | 'vehicle_id';
const FILTERS: Record<Kind, FilterKey[]> = {
  destinations: ['peak', 'active'],
  hotels: ['destination_id', 'town', 'star', 'active'],
  vehicles: ['kind', 'ac', 'active'],
  routes: ['destination_id', 'vehicle_id', 'active'],
  activities: ['destination_id', 'active'],
};
const YES_NO: [string, string][] = [['true', 'Yes'], ['false', 'No']];
const selectCls = 'min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200';
const TABS: { kind: Kind; label: string; one: string; hint: string }[] = [
  { kind: 'destinations', label: 'Destinations', one: 'destination', hint: 'Start here: places you sell, with their towns, sights and peak season.' },
  { kind: 'hotels', label: 'Hotels', one: 'hotel', hint: 'Hotels with room types and prices for each meal plan.' },
  { kind: 'vehicles', label: 'Vehicles', one: 'vehicle', hint: 'The cars and buses you offer.' },
  { kind: 'routes', label: 'Routes', one: 'route', hint: 'Transfers and sightseeing runs, priced for each vehicle.' },
  { kind: 'activities', label: 'Activities', one: 'activity', hint: 'Extras guests can add, priced per person.' },
];

type Row = DestinationDto | HotelDto | VehicleDto | RouteDto | ActivityDto;

const HEADERS: Record<Kind, string[]> = {
  destinations: ['Destination', 'Region', 'Towns', 'Sights', 'Peak increase', 'Status'],
  hotels: ['Hotel', 'Destination', 'Town', 'Stars', 'Rooms', 'Price from', 'Status'],
  vehicles: ['Vehicle', 'Type', 'Seats', 'AC', 'Status'],
  routes: ['Route', 'Destination', 'Distance', 'Vehicles priced', 'Status'],
  activities: ['Activity', 'Destination', 'Price per person', 'Duration', 'Status'],
};

function cells(kind: Kind, r: Row): ReactNode[] {
  const status = <Badge tone={r.is_active ? 'green' : 'amber'}>{r.is_active ? 'Active' : 'Hidden'}</Badge>;
  const name = (t: string) => (
    <span className="flex items-center gap-2.5 font-medium text-slate-900">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700"><KindIcon kind={kind} className="h-4 w-4" /></span>
      {t}
    </span>
  );
  switch (kind) {
    case 'destinations': {
      const d = r as DestinationDto;
      return [name(d.name), d.region || '—', d.stay_points.length, d.sights.length, d.peak_markup_percent ? `+${d.peak_markup_percent}%` : '—', status];
    }
    case 'hotels': {
      const h = r as HotelDto;
      const prices = h.room_types.flatMap((x) => [x.ep_paise, x.cp_paise, x.map_paise, x.ap_paise]).filter((p): p is number => p !== null);
      return [name(h.name), h.destination_name, h.stay_point || '—', `${h.star}★`, h.room_types.length, prices.length ? rupees(Math.min(...prices)) : '—', status];
    }
    case 'vehicles': {
      const v = r as VehicleDto;
      return [name(v.name), <span key="k" className="capitalize">{v.kind}</span>, v.capacity, v.ac ? 'Yes' : 'No', status];
    }
    case 'routes': {
      const x = r as RouteDto;
      return [name(`${x.from_point} → ${x.to_point}`), x.destination_name, x.distance_km ? `${x.distance_km} km` : '—', x.prices.length, status];
    }
    case 'activities': {
      const a = r as ActivityDto;
      return [name(a.name), a.destination_name, rupees(a.price_per_person_paise), a.duration_hours ? `${a.duration_hours} h` : '—', status];
    }
  }
}

export default function CataloguePage() {
  const { allowed } = useMe();
  const kindParam = String(useParams().kind);
  const tab = TABS.find((t) => t.kind === kindParam);
  if (!tab) notFound();
  const kind = tab.kind;
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [fv, setFv] = useState<Partial<Record<FilterKey, string>>>({});
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const dests = useDestinations();
  const vehicles = useVehicles();
  const shown = FILTERS[kind];
  const setFilter = (k: FilterKey, v: string) => {
    // Keep the chosen town unless the new destination does not have it.
    setFv((cur) => {
      const next = { ...cur, [k]: v };
      if (k === 'destination_id' && cur.town && v && !(dests.data?.items.find((d) => d.id === v)?.stay_points ?? []).includes(cur.town)) next.town = '';
      return next;
    });
    setPage(1);
  };
  // Towns of the chosen destination, or every town when none is chosen.
  const towns = fv.destination_id
    ? (dests.data?.items.find((d) => d.id === fv.destination_id)?.stay_points ?? [])
    : [...new Set((dests.data?.items ?? []).flatMap((d) => d.stay_points))].sort();
  const activeFilters = shown.filter((k) => fv[k]);

  useEffect(() => {
    const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => { setSearch(''); setQ(''); setFv({}); setPage(1); setEditing(null); }, [kind]);

  const params = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
  if (q) params.set('q', q);
  for (const k of shown) if (fv[k]) params.set(k, fv[k]!);
  const list = useQuery({
    queryKey: ['catalogue', kind, params.toString()],
    queryFn: () => api<Page<Row>>(`/catalogue/${kind}?${params}`),
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === kind ? prev : undefined),
  });

  const canAdd = allowed('catalogue', 'add');
  const formProps = { onClose: () => setEditing(null), canEdit: allowed('catalogue', 'edit'), canDelete: allowed('catalogue', 'delete') };
  const existing = editing === 'new' ? null : editing;

  return (
    <>
      <PageHeader title="Catalogue" action={canAdd && <Button onClick={() => setEditing('new')}>+ Add {tab.one}</Button>} />
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <Link key={t.kind} href={`/catalogue/${t.kind}`}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-1.5 text-sm font-medium ${kind === t.kind ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
            <KindIcon kind={t.kind} className="h-4 w-4" />
            {t.label}
          </Link>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Search ${tab.label.toLowerCase()}`} aria-label="Search"
          className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200 sm:max-w-xs" />
        {shown.includes('destination_id') && (
          <select value={fv.destination_id ?? ''} onChange={(e) => setFilter('destination_id', e.target.value)} aria-label="Filter by destination" className={selectCls}>
            <option value="">All destinations</option>
            {dests.data?.items.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        )}
        {shown.includes('town') && (
          <select value={fv.town ?? ''} onChange={(e) => setFilter('town', e.target.value)}aria-label="Filter by town" className={selectCls}>
            <option value="">All towns</option>
            {towns.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        )}
        {shown.includes('star') && (
          <select value={fv.star ?? ''} onChange={(e) => setFilter('star', e.target.value)} aria-label="Filter by stars" className={selectCls}>
            <option value="">Any stars</option>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? 's' : ''}</option>)}
          </select>
        )}
        {shown.includes('kind') && (
          <select value={fv.kind ?? ''} onChange={(e) => setFilter('kind', e.target.value)} aria-label="Filter by type" className={`${selectCls} capitalize`}>
            <option value="">All types</option>
            {VEHICLE_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        )}
        {shown.includes('ac') && (
          <select value={fv.ac ?? ''} onChange={(e) => setFilter('ac', e.target.value)} aria-label="Filter by AC" className={selectCls}>
            <option value="">AC and non-AC</option>
            <option value="true">AC only</option>
            <option value="false">Non-AC only</option>
          </select>
        )}
        {shown.includes('vehicle_id') && (
          <select value={fv.vehicle_id ?? ''} onChange={(e) => setFilter('vehicle_id', e.target.value)} aria-label="Filter by vehicle" className={selectCls}>
            <option value="">Any vehicle priced</option>
            {vehicles.data?.items.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        )}
        {shown.includes('peak') && (
          <select value={fv.peak ?? ''} onChange={(e) => setFilter('peak', e.target.value)} aria-label="Filter by peak season" className={selectCls}>
            <option value="">Peak season: any</option>
            {YES_NO.map(([v, l]) => <option key={v} value={v}>Peak increase: {l}</option>)}
          </select>
        )}
        {shown.includes('active') && (
          <select value={fv.active ?? ''} onChange={(e) => setFilter('active', e.target.value)} aria-label="Filter by status" className={selectCls}>
            <option value="">Active and hidden</option>
            <option value="true">Active only</option>
            <option value="false">Hidden only</option>
          </select>
        )}
        {(activeFilters.length > 0 || search) && (
          <Button variant="ghost" onClick={() => { setSearch(''); setFv({}); setPage(1); }}>Clear filters</Button>
        )}
      </div>

      {list.isError && <ErrorNote message={list.error.message} />}
      {list.isLoading && <p className="text-slate-500">Loading…</p>}
      {list.data && list.data.items.length === 0 && (
        <EmptyState title={q || activeFilters.length ? 'Nothing matches' : `No ${tab.label.toLowerCase()} yet`} hint={q || activeFilters.length ? 'Try clearing a filter.' : tab.hint}
          action={!q && !activeFilters.length && canAdd && <Button onClick={() => setEditing('new')}>+ Add {tab.one}</Button>} />
      )}
      {list.data && list.data.items.length > 0 && (
        <DataTable headers={HEADERS[kind]} minWidth={560}>
          {list.data.items.map((r) => (
            <Tr key={r.id} onClick={() => setEditing(r)}>
              {cells(kind, r).map((c, i) => <Td key={i}>{c}</Td>)}
            </Tr>
          ))}
        </DataTable>
      )}
      {list.data && <Pager page={page} limit={LIMIT} total={list.data.total} onPage={setPage} />}

      {editing && kind === 'destinations' && <DestinationForm existing={existing as DestinationDto | null} {...formProps} />}
      {editing && kind === 'hotels' && <HotelForm existing={existing as HotelDto | null} {...formProps} />}
      {editing && kind === 'vehicles' && <VehicleForm existing={existing as VehicleDto | null} {...formProps} />}
      {editing && kind === 'routes' && <RouteForm existing={existing as RouteDto | null} {...formProps} />}
      {editing && kind === 'activities' && <ActivityForm existing={existing as ActivityDto | null} {...formProps} />}
    </>
  );
}
