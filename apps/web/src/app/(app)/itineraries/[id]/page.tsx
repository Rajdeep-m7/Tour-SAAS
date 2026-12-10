'use client';

import { BackLink } from '@/components/BackLink';
import { PhoneField } from '@/components/PhoneField';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  MEAL_PLAN_LABEL, MEAL_PLANS, type BookingDto, type BookingListItemDto, type HotelOption, type Page, type ItineraryDto, type ItineraryInput, type MealPlan, type QuoteDto, type ShareDto,
} from '@toursaas/contracts';
import { Badge, Button, Card, ErrorNote, Field, Select, TextArea } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate, proposalMessage, whatsappLink, ITINERARY_STATUS_LABEL, ITINERARY_STATUS_TONE, rupees } from '@/lib/format';
import { useMe } from '@/lib/session';
import { usePickActivities, usePickHotels, usePickRoutes, usePickVehicles } from '@/lib/catalogueHooks';

const MODES = [['auto', 'By travel date'], ['peak', 'Always peak'], ['normal', 'Always normal']] as const;
const toInput = (d: ItineraryDto): ItineraryInput => {
  const { id: _a, code: _b, status: _c, destination_name: _d, created_at: _e, updated_at: _f, quote: _g, share: _h, response: _i, ...input } = d;
  void [_a, _b, _c, _d, _e, _f, _g, _h, _i];
  return input;
};
const toPaise = (s: string) => Math.max(0, Math.round(Number(s || 0) * 100));
const Row = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className={`flex justify-between ${strong ? 'text-base font-bold text-slate-900' : 'text-slate-600'}`}><span>{label}</span><span>{value}</span></div>
);

export default function ItineraryBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { allowed, data: me } = useMe();
  const saved = useQuery({ queryKey: ['itinerary', id], queryFn: () => api<ItineraryDto>(`/itineraries/${id}`) });
  const [f, setF] = useState<ItineraryInput | null>(null);
  const [dirty, setDirty] = useState(false);
  const [debounced, setDebounced] = useState<ItineraryInput | null>(null);
  const [active, setActive] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (saved.data && !dirty) setF(toInput(saved.data));
  }, [saved.data, dirty]);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(f), 400);
    return () => clearTimeout(t);
  }, [f]);

  const destId = f?.destination_id ?? '';
  const hotels = usePickHotels(destId);
  const routes = usePickRoutes(destId);
  const activities = usePickActivities(destId);
  const vehicles = usePickVehicles();

  const live = useQuery({
    queryKey: ['price', JSON.stringify(debounced)],
    queryFn: () => api<QuoteDto>('/itineraries/price', { body: debounced }),
    enabled: !!debounced && dirty,
    retry: false,
  });
  const quote = dirty && live.data ? live.data : saved.data?.quote;

  const save = useMutation({
    mutationFn: () => api<ItineraryDto>(`/itineraries/${id}`, { method: 'PUT', body: f }),
    onSuccess: (d) => {
      qc.setQueryData(['itinerary', id], d);
      qc.invalidateQueries({ queryKey: ['itineraries'] });
      setDirty(false);
    },
  });
  const share = useMutation({
    mutationFn: () => api<ShareDto>(`/itineraries/${id}/share`, { method: 'POST', body: {} }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['itinerary', id] }); qc.invalidateQueries({ queryKey: ['itineraries'] }); },
  });
  const [copied, setCopied] = useState(false);
  // Is there already a booking for this itinerary? (Only asked once it is approved.)
  const canBook = allowed('bookings', 'add');
  const approved = saved.data?.status === 'approved';
  const existing = useQuery({
    queryKey: ['booking-for', id],
    queryFn: async () => (await api<Page<BookingListItemDto>>(`/bookings?q=${encodeURIComponent(saved.data!.code)}&limit=20`)).items.find((b) => b.itinerary_id === id) ?? null,
    enabled: approved && allowed('bookings', 'read'),
  });
  const book = useMutation({
    mutationFn: () => api<BookingDto>('/bookings', { body: { itinerary_id: id } }),
    onSuccess: (b) => { qc.invalidateQueries({ queryKey: ['bookings'] }); router.push(`/bookings/${b.id}`); },
  });
  // Shares first if needed, then opens WhatsApp. The tab is opened straight away so the browser does not block it.
  const sendWhatsApp = async (it: ItineraryDto) => {
    const tab = window.open('', '_blank');
    try {
      const link = it.share?.path ?? (await share.mutateAsync()).path;
      const url = `${window.location.origin}${link}`;
      const target = whatsappLink(it.customer_phone, proposalMessage(it.customer_name, me?.org.name ?? 'us', url));
      if (tab) tab.location.href = target; else window.location.href = target;
    } catch {
      tab?.close();
    }
  };
  const remove = useMutation({
    mutationFn: () => api(`/itineraries/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['itineraries'] }); router.replace('/itineraries'); },
  });

  if (saved.isLoading || !f) return <p className="text-slate-500">Loading…</p>;
  if (saved.isError) return <ErrorNote message={saved.error.message} />;
  const it = saved.data!;
  const locked = it.status === 'approved' || !allowed('itineraries', 'edit');
  const change = (patch: Partial<ItineraryInput>) => { setF({ ...f, ...patch }); setDirty(true); };
  const num = (k: keyof ItineraryInput, min = 0) => (e: { target: { value: string } }) => change({ [k]: Math.max(min, Number(e.target.value) || 0) } as Partial<ItineraryInput>);

  const setNights = (n: number) => {
    const nights = Math.min(60, Math.max(1, n));
    const days = Array.from({ length: nights + 1 }, (_, i) => f.days[i] ?? { title: i === nights ? 'Departure' : `Day ${i + 1}`, description: '', stay_point: '', route_ids: [], activity_ids: [] });
    // The last day has no overnight stay; drop hotel nights that no longer exist.
    days[nights] = { ...days[nights]!, stay_point: '' };
    change({ nights, days, options: f.options.map((o) => ({ ...o, stays: o.stays.filter((s) => s.day <= nights) })) });
  };
  const setDay = (i: number, patch: Partial<ItineraryInput['days'][number]>) => change({ days: f.days.map((d, j) => (j === i ? { ...d, ...patch } : d)) });
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const setOption = (i: number, patch: Partial<HotelOption>) => change({ options: f.options.map((o, j) => (j === i ? { ...o, ...patch } : o)) });
  const setStay = (oi: number, day: number, patch: { hotel_id?: string; room_name?: string; meal_plan?: MealPlan }) => {
    const o = f.options[oi]!;
    const cur = o.stays.find((s) => s.day === day);
    const hotel = hotels.data?.find((h) => h.id === (patch.hotel_id ?? cur?.hotel_id));
    const next = {
      day,
      hotel_id: patch.hotel_id ?? cur?.hotel_id ?? '',
      room_name: patch.hotel_id && patch.hotel_id !== cur?.hotel_id ? (hotel?.room_types[0]?.name ?? '') : (patch.room_name ?? cur?.room_name ?? ''),
      meal_plan: patch.meal_plan ?? cur?.meal_plan ?? 'cp',
    };
    const stays = next.hotel_id ? [...o.stays.filter((s) => s.day !== day), next] : o.stays.filter((s) => s.day !== day);
    setOption(oi, { stays });
  };

  const day = f.days[active] ?? f.days[0]!;
  const opt = (name: string): HotelOption => ({ name, stays: [], markup_percent: null });

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_23.75rem]">
      <div className="min-w-0 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <BackLink href="/itineraries">All itineraries</BackLink>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{it.title} <span className="text-base font-normal text-slate-400">· {it.code}</span></h1>
            <p className="text-sm text-slate-500">{it.customer_name} · {it.destination_name} · created {fmtDate(it.created_at)} <Badge tone={ITINERARY_STATUS_TONE[it.status]}>{ITINERARY_STATUS_LABEL[it.status]}</Badge></p>
          </div>
          <div className="flex items-center gap-2">
            <Link href={`/itineraries/${id}/preview`} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50">Preview</Link>
            {it.status === 'approved' && existing.data && (
              <Link href={`/bookings/${existing.data.id}`} className="inline-flex min-h-10 items-center rounded-lg bg-brand-700 px-4 text-sm font-medium text-white hover:bg-brand-800">View booking {existing.data.code}</Link>
            )}
            {it.status === 'approved' && existing.isSuccess && !existing.data && canBook && (
              <Button onClick={() => book.mutate()} disabled={book.isPending}>{book.isPending ? 'Creating…' : 'Create booking'}</Button>
            )}
            {it.status !== 'approved' && allowed('itineraries', 'edit') && (
              <Button variant="success" onClick={() => void sendWhatsApp(it)} disabled={share.isPending || dirty} title={dirty ? 'Save your changes first' : 'Share the link and open WhatsApp'}>
                WhatsApp
              </Button>
            )}
            {it.status !== 'approved' && allowed('itineraries', 'edit') && (
              <Button variant="secondary" onClick={() => share.mutate()} disabled={share.isPending || dirty} title={dirty ? 'Save your changes first' : undefined}>
                {share.isPending ? 'Sharing…' : it.share ? (it.status === 'changes_requested' ? 'Share again' : 'Refresh link') : 'Share with customer'}
              </Button>
            )}
            {!locked && (<>
              {dirty && <span className="text-xs text-slate-500">Unsaved changes</span>}
              <Button onClick={() => save.mutate()} disabled={!dirty || save.isPending}>{save.isPending ? 'Saving…' : 'Save changes'}</Button>
            </>)}
          </div>
        </div>
        {it.share && (() => {
          const url = `${typeof window === 'undefined' ? '' : window.location.origin}${it.share.path}`;
          const r = it.response;
          return (
            <Card>
              <p className="text-sm font-medium text-slate-800">Customer link</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input readOnly value={url} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm" />
                <Button variant="secondary" onClick={() => { void navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? 'Copied' : 'Copy link'}</Button>
                <a href={whatsappLink(it.customer_phone, proposalMessage(it.customer_name, me?.org.name ?? 'us', url))} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center rounded-lg bg-green-600 px-4 text-sm font-medium text-white hover:bg-green-700">Send on WhatsApp</a>
              </div>
              {r && (
                <p className={`mt-3 rounded-lg border px-3 py-2 text-sm ${r.action === 'approved' ? 'border-green-200 bg-green-50 text-green-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                  {r.action === 'approved'
                    ? `Customer approved${r.option_name ? ` “${r.option_name}”` : ''} on ${fmtDate(r.at)}.${r.message ? ` Note: ${r.message}` : ''}`
                    : `Customer asked for changes on ${fmtDate(r.at)}: “${r.message}”. Edit, save, then Share again to reopen it.`}
                </p>
              )}
            </Card>
          );
        })()}
        {it.status === 'approved' && <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">This itinerary is approved, so it can no longer be changed.</p>}
        {save.isError && <ErrorNote message={save.error.message} />}
        {share.isError && <ErrorNote message={share.error.message} />}
        {book.isError && <ErrorNote message={book.error.message} />}

        <fieldset disabled={locked} className="space-y-5">
          <Card>
            <h2 className="mb-3 font-semibold text-slate-900">Trip</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Trip title" value={f.title} onChange={(e) => change({ title: e.target.value })} />
              <Field label="Customer" value={f.customer_name} onChange={(e) => change({ customer_name: e.target.value })} />
              <PhoneField label="Mobile" value={f.customer_phone} onChange={(customer_phone) => change({ customer_phone })} />
              <Field label="Travel date" type="date" value={f.start_date ?? ''} onChange={(e) => change({ start_date: e.target.value || null })} />
              <Field label="Nights" type="number" min={1} value={f.nights} onChange={(e) => setNights(Number(e.target.value) || 1)} />
              <Field label="Rooms" type="number" min={1} value={f.rooms} onChange={num('rooms', 1)} />
              <Field label="Adults" type="number" min={1} value={f.adults} onChange={num('adults', 1)} />
              <Field label="Children with bed" type="number" min={0} value={f.children_with_bed} onChange={num('children_with_bed')} />
              <Field label="Children without bed" type="number" min={0} value={f.children_no_bed} onChange={num('children_no_bed')} />
              <Select label="Vehicle" value={f.vehicle_id ?? ''} onChange={(e) => change({ vehicle_id: e.target.value || null })}>
                <option value="">Not chosen</option>
                {vehicles.data?.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.capacity} seats)</option>)}
              </Select>
              <Field label="Number of vehicles" type="number" min={1} value={f.vehicle_count} onChange={num('vehicle_count', 1)} />
              <Select label="Peak-season pricing" value={f.pricing_mode} onChange={(e) => change({ pricing_mode: e.target.value as ItineraryInput['pricing_mode'] })}>
                {MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </div>
          </Card>

          <Card>
            <h2 className="mb-3 font-semibold text-slate-900">Day by day</h2>
            <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
              {f.days.map((d, i) => (
                <button key={i} type="button" onClick={() => setActive(i)} className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium ${i === active ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
                  Day {i + 1}{d.stay_point ? ` · ${d.stay_point}` : ''}
                </button>
              ))}
            </div>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Title" value={day.title} onChange={(e) => setDay(active, { title: e.target.value })} />
                {active < f.nights ? (
                  <Select label="Night stay" value={day.stay_point} onChange={(e) => setDay(active, { stay_point: e.target.value })}>
                    <option value="">No stay</option>
                    {[...new Set([...(hotels.data ?? []).map((h) => h.stay_point).filter(Boolean), day.stay_point].filter(Boolean))].map((s) => <option key={s} value={s}>{s}</option>)}
                  </Select>
                ) : <p className="self-end pb-3 text-sm text-slate-500">Last day: no overnight stay</p>}
              </div>
              <TextArea label="What happens" rows={3} value={day.description} onChange={(e) => setDay(active, { description: e.target.value })} />
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="mb-1 text-sm font-medium text-slate-700">Transfers and sightseeing</p>
                  {routes.data?.length === 0 && <p className="text-xs text-slate-500">No routes for this destination yet.</p>}
                  {routes.data?.map((r) => (
                    <label key={r.id} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" checked={day.route_ids.includes(r.id)} onChange={() => setDay(active, { route_ids: toggle(day.route_ids, r.id) })} />{r.from_point} → {r.to_point}</label>
                  ))}
                </div>
                <div>
                  <p className="mb-1 text-sm font-medium text-slate-700">Activities</p>
                  {activities.data?.length === 0 && <p className="text-xs text-slate-500">No activities for this destination yet.</p>}
                  {activities.data?.map((a) => (
                    <label key={a.id} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" checked={day.activity_ids.includes(a.id)} onChange={() => setDay(active, { activity_ids: toggle(day.activity_ids, a.id) })} />{a.name} <span className="text-slate-400">{rupees(a.price_per_person_paise)}/person</span></label>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">Hotels and price options</h2>
              {f.options.length < 4 && <Button type="button" variant="secondary" onClick={() => change({ options: [...f.options, opt(`Option ${f.options.length + 1}`)] })}>+ Add option</Button>}
            </div>
            {f.options.length === 0 && <p className="text-sm text-slate-500">No hotel options yet. Without one, the price covers transport and activities only. Add an option, such as “3 star”, and choose a hotel for each night.</p>}
            <div className="space-y-5">
              {f.options.map((o, oi) => (
                <div key={oi} className="rounded-lg border border-slate-200 p-4">
                  <div className="mb-3 flex flex-wrap items-end gap-3">
                    <Field label="Option name" value={o.name} onChange={(e) => setOption(oi, { name: e.target.value })} />
                    <Field label="Markup % (blank = default)" type="number" min={0} value={o.markup_percent ?? ''} onChange={(e) => setOption(oi, { markup_percent: e.target.value === '' ? null : Number(e.target.value) })} />
                    <Button type="button" variant="ghost" onClick={() => change({ options: f.options.filter((_, j) => j !== oi) })}>Remove</Button>
                  </div>
                  <div className="space-y-3">
                    {f.days.slice(0, f.nights).map((d, i) => {
                      const stay = o.stays.find((s) => s.day === i + 1);
                      const list = (hotels.data ?? []).filter((h) => !d.stay_point || !h.stay_point || h.stay_point.toLowerCase() === d.stay_point.toLowerCase() || h.id === stay?.hotel_id);
                      const hotel = hotels.data?.find((h) => h.id === stay?.hotel_id);
                      return (
                        <div key={i} className="grid items-end gap-3 sm:grid-cols-[5.625rem_1fr_1fr_1fr]">
                          <p className="pb-3 text-sm font-medium text-slate-700">Night {i + 1}<span className="block text-xs font-normal text-slate-400">{d.stay_point || 'no town set'}</span></p>
                          <Select aria-label={`Hotel night ${i + 1}`} value={stay?.hotel_id ?? ''} onChange={(e) => setStay(oi, i + 1, { hotel_id: e.target.value })}>
                            <option value="">No hotel</option>
                            {list.map((h) => <option key={h.id} value={h.id}>{h.name} ({h.star}★)</option>)}
                          </Select>
                          <Select aria-label={`Room night ${i + 1}`} value={stay?.room_name ?? ''} disabled={!hotel} onChange={(e) => setStay(oi, i + 1, { room_name: e.target.value })}>
                            {hotel?.room_types.map((r) => <option key={r.name} value={r.name}>{r.name}</option>)}
                          </Select>
                          <Select aria-label={`Meals night ${i + 1}`} value={stay?.meal_plan ?? 'cp'} disabled={!hotel} onChange={(e) => setStay(oi, i + 1, { meal_plan: e.target.value as MealPlan })}>
                            {MEAL_PLANS.map((m) => <option key={m} value={m}>{MEAL_PLAN_LABEL[m]}</option>)}
                          </Select>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="mb-3 font-semibold text-slate-900">Pricing</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Your markup (%)" type="number" min={0} value={f.markup_percent} onChange={(e) => change({ markup_percent: Math.max(0, Number(e.target.value) || 0) })} />
              <Field label="Discount (₹)" type="number" min={0} value={f.discount_paise / 100} onChange={(e) => change({ discount_paise: toPaise(e.target.value) })} />
              <Field label="GST (%)" type="number" min={0} value={f.gst_percent} onChange={(e) => change({ gst_percent: Math.max(0, Number(e.target.value) || 0) })} />
            </div>
            <div className="mt-4"><TextArea label="Notes for the customer" rows={2} value={f.notes} onChange={(e) => change({ notes: e.target.value })} /></div>
          </Card>
        </fieldset>

        {allowed('itineraries', 'delete') && (
          <div className="pb-6">
            {confirmDelete ? (
              <span className="flex items-center gap-2 text-sm">Delete this itinerary for good?
                <Button variant="danger" onClick={() => remove.mutate()} disabled={remove.isPending}>Yes, delete</Button>
                <Button variant="ghost" onClick={() => setConfirmDelete(false)}>No</Button></span>
            ) : <Button variant="ghost" onClick={() => setConfirmDelete(true)}>Delete itinerary</Button>}
          </div>
        )}
      </div>

      <aside className="xl:sticky xl:top-20 xl:self-start">
        <h2 className="mb-2 font-semibold text-slate-900">Price {live.isFetching && <span className="text-xs font-normal text-slate-400">updating…</span>}</h2>
        {live.isError && <ErrorNote message={live.error.message} />}
        <div className="space-y-4">
          {quote?.options.map((o) => (
            <Card key={o.name} className="space-y-1.5 text-sm">
              <p className="font-semibold text-slate-900">{o.name}</p>
              {o.hotel_paise > 0 && <Row label="Hotels" value={rupees(o.hotel_paise)} />}
              <Row label="Transport" value={rupees(o.transport_paise)} />
              {o.activities_paise > 0 && <Row label="Activities" value={rupees(o.activities_paise)} />}
              <Row label={`Markup ${o.markup_percent}%`} value={rupees(o.markup_paise)} />
              {o.discount_paise > 0 && <Row label="Discount" value={`− ${rupees(o.discount_paise)}`} />}
              <Row label={`GST ${f.gst_percent}%`} value={rupees(o.gst_paise)} />
              <div className="border-t border-slate-200 pt-1.5"><Row label="Total" value={rupees(o.total_paise)} strong /></div>
              <p className="text-right text-xs text-slate-500">{rupees(o.per_person_paise)} per person</p>
              {o.warnings.map((w) => <p key={w} className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-700">{w}</p>)}
              <details className="text-xs text-slate-500">
                <summary className="cursor-pointer">How this was worked out</summary>
                <ul className="mt-1 space-y-0.5">
                  {[...o.hotel_lines, ...quote.transport_lines, ...quote.activity_lines].map((l, i) => <li key={i} className="flex justify-between gap-2"><span>{l.label}</span><span>{rupees(l.amount_paise)}</span></li>)}
                </ul>
              </details>
            </Card>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-400">Prices are worked out on our server from your catalogue, so what you see here is what the customer gets.</p>
      </aside>
    </div>
  );
}
