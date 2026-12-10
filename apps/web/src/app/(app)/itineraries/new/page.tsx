'use client';

import { PhoneField, phoneComplete } from '@/components/PhoneField';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import type { HotelDto, ItineraryDto, ItineraryInput, LeadDto } from '@toursaas/contracts';
import { Button, Card, ErrorNote, Field, PageHeader, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { rupees } from '@/lib/format';
import { usePickDestinations, usePickHotels, usePickVehicles } from '@/lib/catalogueHooks';

const STEPS = ['Trip', 'Stay and travel', 'Review'];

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
    const id = new URLSearchParams(window.location.search).get('lead');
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

  return (
    <>
      <PageHeader title="New itinerary" />
      <ol className="mb-5 flex gap-2 text-sm">
        {STEPS.map((s, i) => (
          <li key={s} className={`rounded-full px-4 py-1.5 font-medium ${i === step ? 'bg-brand-700 text-white' : i < step ? 'bg-brand-100 text-brand-800' : 'bg-white text-slate-500 ring-1 ring-slate-200'}`}>{i + 1}. {s}</li>
        ))}
      </ol>

      <Card className="max-w-3xl">
        {step === 0 && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Customer name" value={f.customer_name} onChange={set('customer_name')} required autoFocus />
              <PhoneField label="Mobile number" value={f.customer_phone} onChange={(customer_phone) => setF({ ...f, customer_phone })} />
              <Select label="Destination" value={f.destination_id} onChange={set('destination_id')} required>
                <option value="">Choose…</option>
                {dests.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
              <Field label="Travel date" type="date" value={f.start_date} onChange={set('start_date')} hint="Used to apply peak-season prices" />
              <Field label="Nights" type="number" min={1} max={30} value={f.nights} onChange={set('nights')} />
              <Field label="Trip title" value={f.title} onChange={set('title')} placeholder={`${dest?.name ?? 'Sikkim'} ${nights}N`} />
              <Field label="Adults" type="number" min={1} value={f.adults} onChange={set('adults')} />
              <Field label="Children (with bed)" type="number" min={0} value={f.children} onChange={set('children')} />
              <Field label="Rooms" type="number" min={1} value={f.rooms} onChange={set('rooms')} />
            </div>
            {dests.data?.length === 0 && <p className="text-sm text-slate-600">Add a destination in the catalogue first.</p>}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <Select label="Vehicle" value={f.vehicle_id} onChange={set('vehicle_id')}>
              <option value="">Choose later</option>
              {vehicles.data?.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.capacity} seats)</option>)}
            </Select>
            <div>
              <p className="mb-2 text-sm font-medium text-slate-700">Where do they stay each night?</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {towns.map((t, i) => (
                  <Select key={i} label={`Night ${i + 1}`} value={t} onChange={(e) => setTowns(towns.map((x, j) => (j === i ? e.target.value : x)))}>
                    {(dest?.stay_points.length ? dest.stay_points : [dest?.name ?? '']).map((s) => <option key={s} value={s}>{s}</option>)}
                  </Select>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-500">We pick a hotel for each night from your catalogue. You can change hotels, routes and activities next.</p>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3 text-sm">
            <p><b>{body?.title}</b> for {f.customer_name}</p>
            <p className="text-slate-600">{nights} nights · {f.adults} adults{Number(f.children) ? ` · ${f.children} children` : ''} · {f.rooms} room(s){f.start_date ? ` · from ${f.start_date}` : ''}</p>
            {price.isLoading && <p className="text-slate-500">Working out the price…</p>}
            {price.data?.options[0] && (
              <div className="rounded-lg bg-brand-50 p-4">
                <p className="text-xs text-slate-600">Estimated price (with GST)</p>
                <p className="text-2xl font-bold text-brand-800">{rupees(price.data.options[0].total_paise)}</p>
                {price.data.options[0].warnings.map((w) => <p key={w} className="mt-1 text-xs text-slate-600">{w}</p>)}
              </div>
            )}
            <p className="text-slate-500">Add routes, activities and more hotel choices in the builder.</p>
            {create.isError && <ErrorNote message={create.error.message} />}
          </div>
        )}

        <div className="mt-6 flex justify-between">
          <Button variant="secondary" onClick={() => (step === 0 ? router.push('/itineraries') : setStep(step - 1))}>{step === 0 ? 'Cancel' : 'Back'}</Button>
          {step < 2 ? (
            <Button disabled={step === 0 && !step1Ok} onClick={() => setStep(step + 1)}>Next</Button>
          ) : (
            <Button disabled={create.isPending || !body} onClick={() => create.mutate()}>{create.isPending ? 'Creating…' : 'Create itinerary'}</Button>
          )}
        </div>
      </Card>
    </>
  );
}
