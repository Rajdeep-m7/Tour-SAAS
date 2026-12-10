'use client';

import { DatePicker } from '@/components/DatePicker';
import { PhoneField } from '@/components/PhoneField';
import { useState } from 'react';
import {
  MEAL_PLAN_LABEL, MEAL_PLANS, VEHICLE_KINDS,
  type ActivityDto, type DestinationDto, type HotelDto, type RouteDto, type VehicleDto,
} from '@toursaas/contracts';
import { Button, Field, Select, TextArea } from '@/components/ui';
import { EditorModal, fromPaise, splitList, toNum, toPaise, useDestinations, useVehicles } from './shared';

interface FormProps<Dto> {
  existing: Dto | null;
  onClose: () => void;
  canEdit: boolean;
  canDelete: boolean;
}

const PEAK_BTN =
  'flex min-h-10 min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 text-left text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200';

const ActiveNote =({ on }: { on: boolean }) =>
  on ? null : <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">Hidden: it will not be offered when building new itineraries.</p>;

// ---- Destination -------------------------------------------------------------

export function DestinationForm({ existing: e, ...rest }: FormProps<DestinationDto>) {
  const [f, setF] = useState({
    name: e?.name ?? '', region: e?.region ?? '', best_time: e?.best_time ?? '', description: e?.description ?? '',
    stay_points: (e?.stay_points ?? []).join(', '), sights: (e?.sights ?? []).join(', '),
    markup: String(e?.peak_markup_percent ?? 0),
    seasons: (e?.peak_seasons ?? []).map((s) => ({ from: `2026-${s.from}`, to: `2026-${s.to}` })),
  });
  const set = (k: 'name' | 'region' | 'best_time' | 'description' | 'stay_points' | 'sights' | 'markup') => (ev: { target: { value: string } }) =>
    setF({ ...f, [k]: ev.target.value });
  const setSeason = (i: number, k: 'from' | 'to', v: string) =>
    setF({ ...f, seasons: f.seasons.map((s, j) => (j === i ? { ...s, [k]: v } : s)) });
  return (
    <EditorModal<DestinationDto>
      kind="destinations" label="destination" existing={e} {...rest}
      body={() => ({
        name: f.name, region: f.region, best_time: f.best_time, description: f.description,
        stay_points: splitList(f.stay_points), sights: splitList(f.sights),
        peak_markup_percent: Number(f.markup || 0),
        peak_seasons: f.seasons.filter((s) => s.from && s.to).map((s) => ({ from: s.from.slice(5), to: s.to.slice(5) })),
      })}
    >
      {e && <ActiveNote on={e.is_active} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Destination" value={f.name} onChange={set('name')} required minLength={2} autoFocus />
        <Field label="Region" value={f.region} onChange={set('region')} placeholder="East India" />
      </div>
      <Field label="Best time to visit" value={f.best_time} onChange={set('best_time')} placeholder="March to June" />
      <TextArea label="About" rows={3} value={f.description} onChange={set('description')} />
      <TextArea label="Places to stay (towns)" rows={2} value={f.stay_points} onChange={set('stay_points')} hint="Separate with commas, e.g. Gangtok, Pelling, Lachung" />
      <TextArea label="Places to see" rows={3} value={f.sights} onChange={set('sights')} hint="Separate with commas" />
      <div>
        <p className="mb-1 text-sm font-medium text-slate-700">Peak season</p>
        {f.seasons.map((s, i) => (
          <div key={i} className="mb-2 flex items-center gap-2">
            <DatePicker aria-label="Peak starts" placeholder="Starts" className={PEAK_BTN} value={s.from} onChange={(v) => setSeason(i, 'from', v)} />
            <span className="text-slate-500">to</span>
            <DatePicker aria-label="Peak ends" placeholder="Ends" className={PEAK_BTN} value={s.to} onChange={(v) => setSeason(i, 'to', v)} />
            <Button type="button" variant="ghost" onClick={() => setF({ ...f, seasons: f.seasons.filter((_, j) => j !== i) })}>✕</Button>
          </div>
        ))}
        <Button type="button" variant="secondary" onClick={() => setF({ ...f, seasons: [...f.seasons, { from: '', to: '' }] })}>+ Add a peak period</Button>
        <p className="mt-1 text-xs text-slate-500">Every year on these dates. The year you pick is ignored.</p>
      </div>
      <Field label="Peak season price increase (%)" type="number" min={0} max={300} value={f.markup} onChange={set('markup')} hint="Added to hotel and transport prices in the peak period" />
    </EditorModal>
  );
}

// ---- Hotel -------------------------------------------------------------------

interface RoomForm { name: string; occ: string; ep: string; cp: string; map: string; ap: string; extra: string; cwb: string; cnb: string }
const emptyRoom = (): RoomForm => ({ name: '', occ: '3', ep: '', cp: '', map: '', ap: '', extra: '', cwb: '', cnb: '' });

export function HotelForm({ existing: e, ...rest }: FormProps<HotelDto>) {
  const dests = useDestinations();
  const [f, setF] = useState({
    name: e?.name ?? '', destination_id: e?.destination_id ?? '', stay_point: e?.stay_point ?? '',
    star: String(e?.star ?? 3), phone: e?.phone ?? '', address: e?.address ?? '',
    rooms: (e?.room_types ?? []).map((r): RoomForm => ({
      name: r.name, occ: String(r.max_occupancy), ep: fromPaise(r.ep_paise), cp: fromPaise(r.cp_paise), map: fromPaise(r.map_paise),
      ap: fromPaise(r.ap_paise), extra: fromPaise(r.extra_adult_paise), cwb: fromPaise(r.child_with_bed_paise), cnb: fromPaise(r.child_no_bed_paise),
    })),
  });
  const set = (k: 'name' | 'destination_id' | 'stay_point' | 'star' | 'phone' | 'address') => (ev: { target: { value: string } }) => setF({ ...f, [k]: ev.target.value });
  const setRoom = (i: number, k: keyof RoomForm, v: string) => setF({ ...f, rooms: f.rooms.map((r, j) => (j === i ? { ...r, [k]: v } : r)) });
  const stays = dests.data?.items.find((d) => d.id === f.destination_id)?.stay_points ?? [];
  return (
    <EditorModal<HotelDto>
      kind="hotels" label="hotel" existing={e} {...rest}
      body={() => ({
        name: f.name, destination_id: f.destination_id, stay_point: f.stay_point, star: Number(f.star), phone: f.phone, address: f.address,
        room_types: f.rooms.map((r) => ({
          name: r.name, max_occupancy: Number(r.occ || 3),
          ep_paise: toPaise(r.ep), cp_paise: toPaise(r.cp), map_paise: toPaise(r.map), ap_paise: toPaise(r.ap),
          extra_adult_paise: toPaise(r.extra) ?? 0, child_with_bed_paise: toPaise(r.cwb) ?? 0, child_no_bed_paise: toPaise(r.cnb) ?? 0,
        })),
      })}
    >
      {e && <ActiveNote on={e.is_active} />}
      <Field label="Hotel name" value={f.name} onChange={set('name')} required minLength={2} autoFocus />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Destination" value={f.destination_id} onChange={set('destination_id')} required>
          <option value="">Choose…</option>
          {dests.data?.items.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <div>
          <Field label="Town" list="stay-points" value={f.stay_point} onChange={set('stay_point')} placeholder="Gangtok" />
          <datalist id="stay-points">{stays.map((s) => <option key={s} value={s} />)}</datalist>
        </div>
        <Select label="Star rating" value={f.star} onChange={set('star')}>
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} star</option>)}
        </Select>
        <PhoneField label="Phone" value={f.phone} onChange={(phone) => setF({ ...f, phone })} />
      </div>
      <Field label="Address" value={f.address} onChange={set('address')} />
      <div>
        <p className="mb-1 text-sm font-medium text-slate-700">Rooms and prices (₹ per room per night, two adults)</p>
        <p className="mb-2 text-xs text-slate-500">Leave a meal plan empty if the hotel does not offer it.</p>
        {f.rooms.map((r, i) => (
          <div key={i} className="mb-3 space-y-3 rounded-lg border border-slate-200 p-3">
            <div className="flex gap-2">
              <Field label="Room name" value={r.name} onChange={(ev) => setRoom(i, 'name', ev.target.value)} required placeholder="Deluxe" />
              <Field label="Sleeps" type="number" min={1} value={r.occ} onChange={(ev) => setRoom(i, 'occ', ev.target.value)} />
              <Button type="button" variant="ghost" className="mt-6" aria-label="Remove room" onClick={() => setF({ ...f, rooms: f.rooms.filter((_, j) => j !== i) })}>✕</Button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {MEAL_PLANS.map((m) => (
                <Field key={m} label={MEAL_PLAN_LABEL[m]} type="number" min={0} value={r[m]} onChange={(ev) => setRoom(i, m, ev.target.value)} />
              ))}
              <Field label="Extra adult" type="number" min={0} value={r.extra} onChange={(ev) => setRoom(i, 'extra', ev.target.value)} />
              <Field label="Child with bed" type="number" min={0} value={r.cwb} onChange={(ev) => setRoom(i, 'cwb', ev.target.value)} />
              <Field label="Child without bed" type="number" min={0} value={r.cnb} onChange={(ev) => setRoom(i, 'cnb', ev.target.value)} />
            </div>
          </div>
        ))}
        <Button type="button" variant="secondary" onClick={() => setF({ ...f, rooms: [...f.rooms, emptyRoom()] })}>+ Add a room type</Button>
      </div>
    </EditorModal>
  );
}

// ---- Vehicle -----------------------------------------------------------------

export function VehicleForm({ existing: e, ...rest }: FormProps<VehicleDto>) {
  const [f, setF] = useState({ name: e?.name ?? '', kind: e?.kind ?? 'sedan', capacity: String(e?.capacity ?? 4), ac: e?.ac ?? true, notes: e?.notes ?? '' });
  const set = (k: 'name' | 'kind' | 'capacity' | 'notes') => (ev: { target: { value: string } }) => setF({ ...f, [k]: ev.target.value });
  return (
    <EditorModal<VehicleDto>
      kind="vehicles" label="vehicle" existing={e} {...rest}
      body={() => ({ name: f.name, kind: f.kind, capacity: Number(f.capacity), ac: f.ac, notes: f.notes })}
    >
      {e && <ActiveNote on={e.is_active} />}
      <Field label="Vehicle" value={f.name} onChange={set('name')} required minLength={2} autoFocus placeholder="Innova Crysta" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Type" value={f.kind} onChange={set('kind')}>
          {VEHICLE_KINDS.map((k) => <option key={k} value={k}>{k[0]!.toUpperCase() + k.slice(1)}</option>)}
        </Select>
        <Field label="Seats for guests" type="number" min={1} max={60} value={f.capacity} onChange={set('capacity')} required />
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.ac} onChange={(ev) => setF({ ...f, ac: ev.target.checked })} /> Air conditioned</label>
      <Field label="Notes" value={f.notes} onChange={set('notes')} />
    </EditorModal>
  );
}

// ---- Route -------------------------------------------------------------------

export function RouteForm({ existing: e, ...rest }: FormProps<RouteDto>) {
  const dests = useDestinations();
  const vehicles = useVehicles();
  const [f, setF] = useState({
    destination_id: e?.destination_id ?? '', from_point: e?.from_point ?? '', to_point: e?.to_point ?? '',
    km: e?.distance_km?.toString() ?? '', hours: e?.duration_hours?.toString() ?? '',
    prices: Object.fromEntries((e?.prices ?? []).map((p) => [p.vehicle_id, fromPaise(p.price_paise)])) as Record<string, string>,
  });
  const set = (k: 'destination_id' | 'from_point' | 'to_point' | 'km' | 'hours') => (ev: { target: { value: string } }) => setF({ ...f, [k]: ev.target.value });
  // Show active vehicles, plus any already priced on this route even if hidden since.
  const listed = (vehicles.data?.items ?? []).filter((v) => v.is_active || f.prices[v.id] !== undefined);
  return (
    <EditorModal<RouteDto>
      kind="routes" label="route" existing={e} {...rest}
      body={() => ({
        destination_id: f.destination_id, from_point: f.from_point, to_point: f.to_point,
        distance_km: toNum(f.km), duration_hours: toNum(f.hours),
        prices: Object.entries(f.prices).filter(([, v]) => v.trim() !== '').map(([vehicle_id, v]) => ({ vehicle_id, price_paise: toPaise(v)! })),
      })}
    >
      {e && <ActiveNote on={e.is_active} />}
      <Select label="Destination" value={f.destination_id} onChange={set('destination_id')} required>
        <option value="">Choose…</option>
        {dests.data?.items.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
      </Select>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="From" value={f.from_point} onChange={set('from_point')} required placeholder="NJP station" />
        <Field label="To" value={f.to_point} onChange={set('to_point')} required placeholder="Gangtok" />
        <Field label="Distance (km)" type="number" min={0} value={f.km} onChange={set('km')} />
        <Field label="Travel time (hours)" type="number" min={0} step="0.5" value={f.hours} onChange={set('hours')} />
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-slate-700">Price per vehicle (₹)</p>
        {listed.length === 0 && <p className="text-sm text-slate-500">Add vehicles first, then price them here.</p>}
        <div className="grid grid-cols-2 gap-3">
          {listed.map((v) => (
            <Field key={v.id} label={`${v.name} (${v.capacity} seats)`} type="number" min={0} value={f.prices[v.id] ?? ''}
              onChange={(ev) => setF({ ...f, prices: { ...f.prices, [v.id]: ev.target.value } })} />
          ))}
        </div>
      </div>
    </EditorModal>
  );
}

// ---- Activity ----------------------------------------------------------------

export function ActivityForm({ existing: e, ...rest }: FormProps<ActivityDto>) {
  const dests = useDestinations();
  const [f, setF] = useState({
    name: e?.name ?? '', destination_id: e?.destination_id ?? '', price: fromPaise(e?.price_per_person_paise), hours: e?.duration_hours?.toString() ?? '', description: e?.description ?? '',
  });
  const set = (k: keyof typeof f) => (ev: { target: { value: string } }) => setF({ ...f, [k]: ev.target.value });
  return (
    <EditorModal<ActivityDto>
      kind="activities" label="activity" existing={e} {...rest}
      body={() => ({ name: f.name, destination_id: f.destination_id, price_per_person_paise: toPaise(f.price) ?? 0, duration_hours: toNum(f.hours), description: f.description })}
    >
      {e && <ActiveNote on={e.is_active} />}
      <Field label="Activity" value={f.name} onChange={set('name')} required minLength={2} autoFocus placeholder="River rafting" />
      <Select label="Destination" value={f.destination_id} onChange={set('destination_id')} required>
        <option value="">Choose…</option>
        {dests.data?.items.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
      </Select>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Price per person (₹)" type="number" min={0} value={f.price} onChange={set('price')} />
        <Field label="Duration (hours)" type="number" min={0} step="0.5" value={f.hours} onChange={set('hours')} />
      </div>
      <TextArea label="About" rows={3} value={f.description} onChange={set('description')} />
    </EditorModal>
  );
}
