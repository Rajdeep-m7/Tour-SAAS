'use client';

import { PhoneField, phoneComplete } from '@/components/PhoneField';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { HotelDto, ItineraryDto, ItineraryInput, LeadDto } from '@toursaas/contracts';
import { Button, Card, ErrorNote, Field, PageHeader, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { rupees } from '@/lib/format';
import { usePickDestinations, usePickHotels, usePickVehicles } from '@/lib/catalogueHooks';

const STEPS = [
  { name: 'Trip', hint: 'Who and where' },
  { name: 'Stay and travel', hint: 'Hotels and vehicle' },
  { name: 'Review', hint: 'Price and create' },
];

function Stepper({ step }: { step: number }) {
  return (
    <ol className="mb-6 flex items-start" aria-label="Progress">
      {STEPS.map((s, i) => {
        const done = i < step;
        const current = i === step;
        return (
          <li key={s.name} className="relative flex flex-1 flex-col items-center text-center" aria-current={current ? 'step' : undefined}>
            {i > 0 && <span aria-hidden className={`absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2 ${i <= step ? 'bg-brand-600' : 'bg-slate-200'}`} />}
            <span className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold ${done ? 'bg-brand-600 text-white' : current ? 'bg-brand-700 text-white ring-4 ring-brand-100' : 'bg-white text-slate-500 ring-1 ring-slate-300'}`}>
              {done ? '✓' : i + 1}
            </span>
            <span className={`mt-2 text-sm font-semibold ${current || done ? 'text-slate-900' : 'text-slate-500'}`}>{s.name}</span>
            <span className="hidden text-xs text-slate-500 sm:block">{s.hint}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      {hint && <p className="mb-3 text-sm text-slate-500">{hint}</p>}
      <div className={hint ? '' : 'mt-3'}>{children}</div>
    </section>
  );
}

/** A number with minus and plus buttons, so nobody has to type on a phone. */
function Counter({ label, value, min, max = 99, onChange, hint }: { label: string; value: string; min: number; max?: number; onChange: (v: string) => void; hint?: string }) {
  const n = Number(value) || min;
  const btn = 'flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white text-xl text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      <div className="flex items-center gap-2">
        <button type="button" className={btn} aria-label={`Fewer ${label.toLowerCase()}`} disabled={n <= min} onClick={() => onChange(String(Math.max(min, n - 1)))}>−</button>
        <input
          inputMode="numeric"
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
          onBlur={() => onChange(String(Math.min(max, Math.max(min, Number(value) || min))))}
          className="min-h-11 w-14 rounded-lg border border-slate-300 bg-white text-center text-base font-semibold outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
        />
        <button type="button" className={btn} aria-label={`More ${label.toLowerCase()}`} disabled={n >= max} onClick={() => onChange(String(Math.min(max, n + 1)))}>+</button>
      </div>
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2.5 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-900">{children}</dd>
    </div>
  );
}

/** The cheapest room with a breakfast price in the best-matching hotel for a town. */
function pickHotel(hotels: HotelDto[], town: string): { hotel: HotelDto; room: string } | null {
  const scored = hotels
    .filter((h) => h.room_types.some((r) => r.cp_paise !== null))
    .map((h) => ({ h, match: h.stay_point.toLowerCase() === town.toLowerCase() ? 0 : 1, price: Math.min(...h.room_types.map((r) => r.cp_paise ?? Infinity)) }))
    .sort((a, b) => a.match - b.match || a.price - b.price);
  const best = scored[0];
  if (!best) return null;
  const room = best.h.room_types.filter((r) => r.cp_paise !== null).sort((a, b) => (a.cp_paise ?? 0) - (b.cp_paise ?? 0))[0]!;
  return { hotel: best.h, room: room.name };
}

export default function NewItineraryPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [leadId, setLeadId] = useState<string | null>(null);
  const [f, setF] = useState({
    customer_name: '', customer_phone: '', destination_id: '', start_date: '', nights: '4', adults: '2', children: '0', rooms: '1', vehicle_id: '', title: '',
  });
  const [towns, setTowns] = useState<string[]>([]);
  const dests = usePickDestinations();
  const vehicles = usePickVehicles();
  const hotels = usePickHotels(f.destination_id);
  const dest = dests.data?.find((d) => d.id === f.destination_id);
  const nights = Math.max(1, Number(f.nights) || 1);

  // Arriving from a lead: fill in what we already know.
  useEffect(() => {
    const qs = new URLSearchParams(window.location.search);
    const name = qs.get('name');
    if (name) setF((p) => ({ ...p, customer_name: name, customer_phone: qs.get('phone') ?? '' }));
    const id = qs.get('lead');
    if (!id) return;
    api<LeadDto>(`/leads/${id}`).then((l) => {
      setLeadId(l.id);
      setF((p) => ({ ...p, customer_name: l.customer.name, customer_phone: l.customer.phone, nights: String(l.nights ?? 4), adults: String(l.adults), children: String(l.children), start_date: l.travel_date ?? '', title: `${l.destination} trip` }));
    }).catch(() => undefined);
  }, []);

  // Keep one town per night, defaulting to the destination's first town.
  useEffect(() => {
    const first = dest?.stay_points[0] ?? '';
    setTowns((prev) => Array.from({ length: nights }, (_, i) => prev[i] ?? first));
  }, [dest, nights]);

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    if (k === 'destination_id') setTowns([]); // towns belong to the destination, so start again
    setF({ ...f, [k]: e.target.value });
  };

  const body = useMemo((): ItineraryInput | null => {
    if (!f.destination_id) return null;
    const stays = towns.flatMap((town, i) => {
      const p = hotels.data ? pickHotel(hotels.data, town) : null;
      return p ? [{ day: i + 1, hotel_id: p.hotel.id, room_name: p.room, meal_plan: 'cp' as const }] : [];
    });
    const children = Number(f.children) || 0;
    return {
      title: f.title.trim() || `${dest?.name ?? 'Trip'} ${nights}N`,
      lead_id: leadId,
      customer_name: f.customer_name.trim(),
      customer_phone: f.customer_phone.trim(),
      destination_id: f.destination_id,
      start_date: f.start_date || null,
      nights,
      adults: Math.max(1, Number(f.adults) || 1),
      children_with_bed: children,
      children_no_bed: 0,
      rooms: Math.max(1, Number(f.rooms) || 1),
      vehicle_id: f.vehicle_id || null,
      vehicle_count: 1,
      days: Array.from({ length: nights + 1 }, (_, i) => ({ title: i === 0 ? 'Arrival' : i === nights ? 'Departure' : `Day ${i + 1}`, description: '', stay_point: i < nights ? (towns[i] ?? '') : '', route_ids: [], activity_ids: [] })),
      options: stays.length ? [{ name: 'Standard', stays, markup_percent: null }] : [],
      pricing_mode: 'auto',
      markup_percent: 15,
      discount_paise: 0,
      gst_percent: 5,
      notes: '',
    };
  }, [f, towns, hotels.data, dest, nights, leadId]);

  const price = useQuery({
    queryKey: ['price-quick', JSON.stringify(body)],
    queryFn: () => api<{ options: { total_paise: number; warnings: string[] }[] }>('/itineraries/price', { body }),
    enabled: step === 2 && !!body && f.customer_name.trim().length >= 2,
    retry: false,
  });
  const create = useMutation({
    mutationFn: () => api<ItineraryDto>('/itineraries', { body }),
    onSuccess: (it) => router.push(`/itineraries/${it.id}`),
  });

  const step1Ok = f.customer_name.trim().length >= 2 && (!f.customer_phone || phoneComplete(f.customer_phone)) && !!f.destination_id && nights >= 1;

  const guests = `${f.adults} adult${Number(f.adults) === 1 ? '' : 's'}${Number(f.children) ? `, ${f.children} child${Number(f.children) === 1 ? '' : 'ren'}` : ''}`;
  const vehicle = vehicles.data?.find((v) => v.id === f.vehicle_id);
  const hotelFor = (town: string) => (hotels.data ? pickHotel(hotels.data, town) : null);

  return (
    <>
      <PageHeader title="New itinerary" />
      <div className="w-full">
        <div className="mx-auto max-w-2xl"><Stepper step={step} /></div>

        <Card className="p-5 sm:p-8">
          {step === 0 && (
            <div className="space-y-7">
              <Section title="Customer" hint="Who is this trip for?">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <Field label="Customer name" value={f.customer_name} onChange={set('customer_name')} required autoFocus placeholder="e.g. Anita Sharma" />
                  <PhoneField label="Mobile number" value={f.customer_phone} onChange={(customer_phone) => setF({ ...f, customer_phone })} />
                </div>
              </Section>
              <hr className="border-slate-100" />
              <Section title="Trip" hint="Where and when are they going?">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <Select label="Destination" value={f.destination_id} onChange={set('destination_id')} required>
                    <option value="">Choose…</option>
                    {dests.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </Select>
                  <Field label="Travel date" type="date" value={f.start_date} onChange={set('start_date')} hint="Used to apply peak-season prices" />
                  <Counter label="Nights" value={f.nights} min={1} max={30} onChange={(v) => setF((p) => ({ ...p, nights: v }))} hint={`${nights + 1} days in all`} />
                  <Field label="Trip title" value={f.title} onChange={set('title')} placeholder={`${dest?.name ?? 'Sikkim'} ${nights}N`} hint="Optional. Shown to the customer" />
                </div>
                {dests.data?.length === 0 && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Add a destination in the catalogue first.</p>}
              </Section>
              <hr className="border-slate-100" />
              <Section title="Travellers" hint="Used to work out rooms and the price.">
                <div className="grid gap-4 sm:grid-cols-3 xl:max-w-2xl">
                  <Counter label="Adults" value={f.adults} min={1} onChange={(v) => setF((p) => ({ ...p, adults: v }))} />
                  <Counter label="Children" value={f.children} min={0} onChange={(v) => setF((p) => ({ ...p, children: v }))} hint="With their own bed" />
                  <Counter label="Rooms" value={f.rooms} min={1} onChange={(v) => setF((p) => ({ ...p, rooms: v }))} />
                </div>
              </Section>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-7">
              <Section title="Vehicle" hint="Pick one now or leave it for the builder.">
                <div role="radiogroup" aria-label="Vehicle" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                  {[{ id: '', name: 'Choose later', sub: 'Add it in the builder' }, ...(vehicles.data?.map((v) => ({ id: v.id, name: v.name, sub: `${v.capacity} seats` })) ?? [])].map((v) => {
                    const on = f.vehicle_id === v.id;
                    return (
                      <button
                        key={v.id || 'later'}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setF((p) => ({ ...p, vehicle_id: v.id }))}
                        className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition ${on ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-200' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'}`}
                      >
                        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-brand-600' : 'border-slate-300'}`}>{on && <span className="h-2.5 w-2.5 rounded-full bg-brand-600" />}</span>
                        <span>
                          <span className="block text-sm font-semibold text-slate-900">{v.name}</span>
                          <span className="block text-xs text-slate-500">{v.sub}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Section>
              <hr className="border-slate-100" />
              <Section title="Where do they stay each night?" hint="We pick a hotel for each night from your catalogue. You can change hotels, routes and activities next.">
                <ol className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
                  {towns.map((t, i) => {
                    const h = hotelFor(t);
                    return (
                      <li key={i} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3.5">
                        <span className="mt-6 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">{i + 1}</span>
                        <div className="min-w-0 flex-1">
                          <Select label={`Night ${i + 1}`} value={t} onChange={(e) => setTowns(towns.map((x, j) => (j === i ? e.target.value : x)))}>
                            {(dest?.stay_points.length ? dest.stay_points : [dest?.name ?? '']).map((s) => <option key={s} value={s}>{s}</option>)}
                          </Select>
                          <p className={`mt-1.5 text-xs ${h || hotels.isLoading ? 'text-slate-600' : 'text-amber-700'}`}>
                            {hotels.isLoading ? 'Finding a hotel…' : h ? `Hotel: ${h.hotel.name} · ${h.room}` : 'No hotel with a price yet. Add one in the builder.'}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </Section>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-slate-900">{body?.title}</h2>
                <p className="text-sm text-slate-500">for {f.customer_name}{f.customer_phone ? ` · ${f.customer_phone}` : ''}</p>
              </div>
              <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"><dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-4">
                <Row label="Destination">{dest?.name}</Row>
                <Row label="Duration">{nights} night{nights === 1 ? '' : 's'}, {nights + 1} days</Row>
                <Row label="Travel date">{f.start_date || 'Not set'}</Row>
                <Row label="Travellers">{guests} · {f.rooms} room{Number(f.rooms) === 1 ? '' : 's'}</Row>
                <Row label="Vehicle">{vehicle ? vehicle.name : 'To be added'}</Row>
                <Row label="Stays">{towns.length ? Array.from(new Set(towns)).join(', ') : '–'}</Row>
              </dl><div className="space-y-4">
              {price.isLoading && <p className="text-sm text-slate-500">Working out the price…</p>}
              {price.data?.options[0] && (
                <div className="rounded-xl bg-brand-50 p-5">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-600">Estimated price (with GST)</p>
                  <p className="mt-1 text-3xl font-bold text-brand-800">{rupees(price.data.options[0].total_paise)}</p>
                  {price.data.options[0].warnings.map((w) => <p key={w} className="mt-2 text-xs text-amber-800">{w}</p>)}
                </div>
              )}
              <p className="text-sm text-slate-500">Add routes, activities and more hotel choices in the builder.</p>
              </div></div>
              {create.isError && <ErrorNote message={create.error.message} />}
            </div>
          )}

          <div className="mt-8 flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <Button variant="secondary" onClick={() => (step === 0 ? router.push('/itineraries') : setStep(step - 1))}>{step === 0 ? 'Cancel' : 'Back'}</Button>
            {step < 2 ? (
              <Button disabled={step === 0 && !step1Ok} onClick={() => setStep(step + 1)}>Next: {STEPS[step + 1]!.name}</Button>
            ) : (
              <Button disabled={create.isPending || !body} onClick={() => create.mutate()}>{create.isPending ? 'Creating…' : 'Create itinerary'}</Button>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}
