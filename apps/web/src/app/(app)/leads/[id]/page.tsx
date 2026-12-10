'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { LEAD_SOURCES, LEAD_STATUSES, type LeadDto, type LeadStatus } from '@toursaas/contracts';
import { BackLink } from '@/components/BackLink';
import { PhoneIcon, WhatsAppIcon } from '@/components/ContactIcons';
import { FollowUpPicker } from '@/components/FollowUpPicker';
import { Modal } from '@/components/Modal';
import { Button, Card, ErrorNote, Field, Select } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { digitsOnly, fmtDate, fmtDateTime, rupees, SOURCE_LABEL, STATUS_LABEL, STATUS_TONE } from '@/lib/format';
import { useTeam } from '@/lib/hooks';
import { useMe } from '@/lib/session';

/** The status dropdown takes the same colour as the status label, so the current stage is clear at a glance. */
const STATUS_SELECT = {
  blue: 'border-brand-200 bg-brand-50 text-brand-800',
  slate: 'border-slate-300 bg-slate-50 text-slate-700',
  amber: 'border-amber-200 bg-amber-50 text-amber-800',
  green: 'border-green-200 bg-green-50 text-green-800',
  red: 'border-red-200 bg-red-50 text-red-800',
};

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { allowed } = useMe();
  const { members, canSee } = useTeam();
  const canEdit = allowed('leads', 'edit');

  const [editing, setEditing] = useState(false);
  const [losing, setLosing] = useState(false);
  const [lostReason, setLostReason] = useState('');
  const [note, setNote] = useState('');
  const [deleting, setDeleting] = useState(false);

  const lead = useQuery({ queryKey: ['lead', id], queryFn: () => api<LeadDto>(`/leads/${id}`), retry: false });

  const refresh = (data: LeadDto) => {
    qc.setQueryData(['lead', id], data);
    qc.invalidateQueries({ queryKey: ['leads'] });
    qc.invalidateQueries({ queryKey: ['lead-summary'] });
  };
  const update = useMutation({ mutationFn: (body: object) => api<LeadDto>(`/leads/${id}`, { method: 'PUT', body }), onSuccess: refresh });
  const setStatus = useMutation({
    mutationFn: (body: { status: LeadStatus; lost_reason?: string }) => api<LeadDto>(`/leads/${id}/status`, { body }),
    onSuccess: (d) => {
      refresh(d);
      setLosing(false);
      setLostReason('');
    },
  });
  const addNote = useMutation({
    mutationFn: (text: string) => api<LeadDto>(`/leads/${id}/notes`, { body: { text } }),
    onSuccess: (d) => {
      refresh(d);
      setNote('');
    },
  });
  const remove = useMutation({
    mutationFn: () => api(`/leads/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leads'] });
      qc.invalidateQueries({ queryKey: ['lead-summary'] });
      router.replace('/leads');
    },
  });

  if (lead.isLoading) return <p className="text-slate-500">Loading…</p>;
  if (lead.error instanceof ApiError && lead.error.status === 404) {
    return (
      <Card>
        <p className="font-medium text-slate-800">We could not find this lead.</p>
        <div className="mt-3">
          <BackLink href="/leads">Back to leads</BackLink>
        </div>
      </Card>
    );
  }
  if (lead.isError) return <ErrorNote message={lead.error.message} />;
  const l = lead.data!;
  const finished = l.status === 'won' || l.status === 'lost';
  const error = update.error ?? setStatus.error ?? addNote.error ?? remove.error;

  const submitNote = (e: FormEvent) => {
    e.preventDefault();
    if (note.trim()) addNote.mutate(note.trim());
  };

  return (
    <div className="space-y-5">
      <BackLink href="/leads">All leads</BackLink>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            <Link href={`/customers/${l.customer.id}`} className="hover:text-brand-700">
              {l.customer.name}
            </Link>
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {l.code} · {l.customer.phone} · {SOURCE_LABEL[l.source]}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={l.status}
            disabled={!canEdit || setStatus.isPending}
            onChange={(e) => {
              const s = e.target.value as LeadStatus;
              if (s === 'lost') setLosing(true);
              else if (s !== l.status) setStatus.mutate({ status: s });
            }}
            aria-label="Where is this lead?"
            title="Where is this lead?"
            className={`min-h-10 rounded-lg border px-3 text-sm font-medium outline-none disabled:opacity-60 ${STATUS_SELECT[STATUS_TONE[l.status]]}`}
          >
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>{STATUS_LABEL[s]}</option>
            ))}
          </select>
          {allowed('itineraries', 'add') && (
            <Link href={`/itineraries/new?lead=${l.id}`} className="rounded-lg bg-brand-700 px-3 py-2 text-sm font-medium text-white hover:bg-brand-800">
              Create itinerary
            </Link>
          )}
          <a href={`tel:${l.customer.phone}`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50">
            <PhoneIcon />
            Call
          </a>
          <a
            href={`https://wa.me/${digitsOnly(l.customer.phone)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-sm font-medium text-white hover:bg-green-700"
          >
            <WhatsAppIcon />
            WhatsApp
          </a>
        </div>
      </div>

      {error && <ErrorNote message={error.message} />}

      {/* Lost reason: only when the status is lost, or being set to lost */}
      {((l.status === 'lost' && l.lost_reason) || losing) && (
      <Card>
        {l.status === 'lost' && l.lost_reason && <p className="text-sm text-red-700">Lost because: {l.lost_reason}</p>}
        {losing && (
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setStatus.mutate({ status: 'lost', lost_reason: lostReason });
            }}
          >
            <input
              autoFocus
              value={lostReason}
              onChange={(e) => setLostReason(e.target.value)}
              placeholder="Why was it lost? (too expensive, chose another agency…)"
              className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
            />
            <Button type="submit" variant="danger" disabled={lostReason.trim().length < 2 || setStatus.isPending}>
              Mark as lost
            </Button>
            <Button type="button" variant="ghost" onClick={() => setLosing(false)}>
              Cancel
            </Button>
          </form>
        )}
      </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="space-y-5 lg:col-span-3">
          {/* Trip */}
          <Card>
            <div className="-mt-1 mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="font-semibold text-slate-900">Trip</h2>
              {canEdit && !editing && (
                <Button variant="ghost" onClick={() => setEditing(true)}>
                  Edit
                </Button>
              )}
            </div>
            {!editing ? (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full min-w-[34rem] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-left font-semibold text-slate-800">
                      {['Destination', 'Travel date', 'Nights', 'Travellers', 'Budget', 'Source'].map((h) => (
                        <th key={h} className="whitespace-nowrap border-r border-slate-200 px-3 py-2.5 last:border-r-0">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="align-top text-slate-900">
                      {[
                        l.destination,
                        fmtDate(l.travel_date),
                        l.nights ?? '—',
                        `${l.adults} adult${l.adults === 1 ? '' : 's'}${l.children ? `, ${l.children} child${l.children === 1 ? '' : 'ren'}` : ''}`,
                        rupees(l.budget_paise),
                        SOURCE_LABEL[l.source],
                      ].map((v, i) => (
                        <td key={i} className="border-r border-slate-200 px-3 py-3 last:border-r-0">{v}</td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <TripForm
                lead={l}
                busy={update.isPending}
                onCancel={() => setEditing(false)}
                onSave={(body) => update.mutate(body, { onSuccess: () => setEditing(false) })}
              />
            )}
          </Card>

          {/* Timeline */}
          <Card>
            <h2 className="mb-4 border-b border-slate-200 pb-3 font-semibold text-slate-900">Notes and history</h2>
            {canEdit && (
              <form onSubmit={submitNote} className="mb-4 flex gap-2">
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Add a note…"
                  aria-label="Add a note"
                  maxLength={2000}
                  className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                />
                <Button type="submit" disabled={!note.trim() || addNote.isPending}>
                  Add
                </Button>
              </form>
            )}
            {l.notes.length === 0 ? (
              <p className="text-sm text-slate-500">Nothing yet. Notes, status changes and hand-overs appear here.</p>
            ) : (
              <ol className="space-y-3">
                {[...l.notes].reverse().map((n) => (
                  <li key={n.id} className="flex gap-3">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.kind === 'note' ? 'bg-brand-500' : 'bg-slate-300'}`} />
                    <div className="min-w-0">
                      <p className={`whitespace-pre-wrap break-words text-sm ${n.kind === 'note' ? 'text-slate-900' : 'text-slate-600'}`}>{n.text}</p>
                      <p className="text-xs text-slate-400">
                        {n.by_name} · {fmtDateTime(n.at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="space-y-5 lg:col-span-2">
          <Card>
            <h2 className="mb-4 border-b border-slate-200 pb-3 font-semibold text-slate-900">Follow-up</h2>
            {finished ? (
              <p className="text-sm text-slate-500">This lead is {STATUS_LABEL[l.status].toLowerCase()}, so there is nothing to follow up.</p>
            ) : (
              <FollowUpPicker value={l.next_follow_up_at} disabled={!canEdit} onChange={(iso) => update.mutate({ next_follow_up_at: iso })} />
            )}
          </Card>

          <Card>
            <h2 className="mb-4 border-b border-slate-200 pb-3 font-semibold text-slate-900">Assigned to</h2>
            {canSee && canEdit ? (
              <Select value={l.assigned_to?.user_id ?? ''} onChange={(e) => update.mutate({ assigned_to: e.target.value || null })} aria-label="Assign to">
                <option value="">Nobody yet</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.name ?? m.phone} ({m.role})
                  </option>
                ))}
              </Select>
            ) : (
              <p className="text-sm text-slate-700">{l.assigned_to?.name ?? 'Not assigned'}</p>
            )}
          </Card>

          {allowed('leads', 'delete') && (
            <Button variant="danger" className="w-full rounded-full" onClick={() => setDeleting(true)}>
              Delete lead
            </Button>
          )}
        </div>
      </div>

      {deleting && (
        <Modal title="Delete this lead?" onClose={() => setDeleting(false)}>
          <p className="text-sm text-slate-600">
            {l.code} for {l.customer.name} and its notes will be removed. The customer stays. This cannot be undone.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleting(false)}>
              Keep it
            </Button>
            <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
              Delete
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function TripForm({ lead, busy, onSave, onCancel }: { lead: LeadDto; busy: boolean; onSave: (b: object) => void; onCancel: () => void }) {
  const [destination, setDestination] = useState(lead.destination);
  const [travelDate, setTravelDate] = useState(lead.travel_date ?? '');
  const [nights, setNights] = useState(lead.nights?.toString() ?? '');
  const [adults, setAdults] = useState(String(lead.adults));
  const [children, setChildren] = useState(String(lead.children));
  const [budget, setBudget] = useState(lead.budget_paise !== null ? String(lead.budget_paise / 100) : '');
  const [source, setSource] = useState(lead.source);

  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          destination,
          travel_date: travelDate || null,
          nights: nights ? Number(nights) : null,
          adults: Number(adults) || 1,
          children: Number(children) || 0,
          budget_paise: budget ? Math.round(Number(budget) * 100) : null,
          source,
        });
      }}
    >
      <Field label="Destination" value={destination} onChange={(e) => setDestination(e.target.value)} required minLength={2} />
      <Field label="Travel date" type="date" value={travelDate} onChange={(e) => setTravelDate(e.target.value)} />
      <Field label="Nights" type="number" min={1} max={60} value={nights} onChange={(e) => setNights(e.target.value)} />
      <Field label="Budget (₹)" type="number" min={0} value={budget} onChange={(e) => setBudget(e.target.value)} />
      <Field label="Adults" type="number" min={1} max={50} value={adults} onChange={(e) => setAdults(e.target.value)} />
      <Field label="Children" type="number" min={0} max={50} value={children} onChange={(e) => setChildren(e.target.value)} />
      <Select label="Source" value={source} onChange={(e) => setSource(e.target.value as typeof source)}>
        {LEAD_SOURCES.map((s) => (
          <option key={s} value={s}>
            {SOURCE_LABEL[s]}
          </option>
        ))}
      </Select>
      <div className="flex items-end justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
  );
}
