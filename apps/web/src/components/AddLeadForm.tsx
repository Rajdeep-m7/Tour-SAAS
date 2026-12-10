'use client';

import { PhoneField } from '@/components/PhoneField';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { LEAD_SOURCES, type CreateLeadBody, type CustomerDto, type LeadDto, type Page } from '@toursaas/contracts';
import { Button, ErrorNote, Field, Select, TextArea } from '@/components/ui';
import { FollowUpPicker } from '@/components/FollowUpPicker';
import { api } from '@/lib/api';
import { SOURCE_LABEL } from '@/lib/format';
import { useTeam } from '@/lib/hooks';

/** Creates a lead. A phone number already on file reuses that customer instead of making a duplicate. */
export function AddLeadForm({
  customer,
  onDone,
}: {
  /** Pre-fill when adding a lead from a customer's page. */
  customer?: { id: string; name: string; phone: string };
  onDone: (lead: LeadDto) => void;
}) {
  const qc = useQueryClient();
  const { members, canSee } = useTeam();
  const [name, setName] = useState(customer?.name ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [existing, setExisting] = useState<CustomerDto | null>(null);
  const [destination, setDestination] = useState('');
  const [nights, setNights] = useState('');
  const [travelDate, setTravelDate] = useState('');
  const [adults, setAdults] = useState('2');
  const [children, setChildren] = useState('0');
  const [budget, setBudget] = useState('');
  const [source, setSource] = useState<(typeof LEAD_SOURCES)[number]>('manual');
  const [assignedTo, setAssignedTo] = useState('');
  const [followUp, setFollowUp] = useState<string | null>(null);
  const [note, setNote] = useState('');

  async function lookup() {
    if (customer || phone.replace(/\D/g, '').length < 10) return setExisting(null);
    try {
      const r = await api<Page<CustomerDto>>(`/customers?q=${encodeURIComponent(phone)}&limit=5`);
      const digits = phone.replace(/\D/g, '').slice(-10);
      const match = r.items.find((c) => c.phone.endsWith(digits)) ?? null;
      setExisting(match);
      if (match && !name) setName(match.name);
    } catch {
      setExisting(null);
    }
  }

  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<LeadDto>('/leads', { body }),
    onSuccess: (lead) => {
      qc.invalidateQueries({ queryKey: ['leads'] });
      qc.invalidateQueries({ queryKey: ['lead-summary'] });
      qc.invalidateQueries({ queryKey: ['customers'] });
      onDone(lead);
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const body: Record<string, unknown> = {
      destination,
      nights: nights ? Number(nights) : null,
      travel_date: travelDate || null,
      adults: Number(adults) || 1,
      children: Number(children) || 0,
      budget_paise: budget ? Math.round(Number(budget) * 100) : null,
      source,
      assigned_to: assignedTo || null,
      next_follow_up_at: followUp,
      note,
    };
    if (customer) body.customer_id = customer.id;
    else body.customer = { name, phone };
    create.mutate(body as unknown as CreateLeadBody);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {create.isError && <ErrorNote message={create.error.message} />}

      {!customer && (
        <div className="grid gap-4 sm:grid-cols-2">
          <PhoneField label="Mobile number" value={phone} onChange={setPhone} onBlur={lookup} required autoFocus />
          <Field label="Customer name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          {existing && (
            <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800 sm:col-span-2">
              Existing customer: <strong>{existing.name}</strong>
              {existing.city ? `, ${existing.city}` : ''}. This lead will be added to them.
            </p>
          )}
        </div>
      )}
      {customer && (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
          For <strong>{customer.name}</strong> ({customer.phone})
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Where to?" value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Sikkim" required minLength={2} autoFocus={!!customer} />
        <Field label="Travel date" type="date" value={travelDate} onChange={(e) => setTravelDate(e.target.value)} />
        <Field label="Nights" type="number" min={1} max={60} value={nights} onChange={(e) => setNights(e.target.value)} />
        <Field label="Budget (₹)" type="number" min={0} value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Optional" />
        <Field label="Adults" type="number" min={1} max={50} value={adults} onChange={(e) => setAdults(e.target.value)} />
        <Field label="Children" type="number" min={0} max={50} value={children} onChange={(e) => setChildren(e.target.value)} />
        <Select label="Where did it come from?" value={source} onChange={(e) => setSource(e.target.value as typeof source)}>
          {LEAD_SOURCES.map((s) => (
            <option key={s} value={s}>
              {SOURCE_LABEL[s]}
            </option>
          ))}
        </Select>
        {canSee && (
          <Select label="Assign to" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
            <option value="">Nobody yet</option>
            {members.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.name ?? m.phone} ({m.role})
              </option>
            ))}
          </Select>
        )}
      </div>

      <FollowUpPicker value={followUp} onChange={setFollowUp} />
      <TextArea label="Note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did they ask for?" />

      <Button type="submit" className="w-full" disabled={create.isPending}>
        {create.isPending ? 'Adding…' : 'Add lead'}
      </Button>
    </form>
  );
}
