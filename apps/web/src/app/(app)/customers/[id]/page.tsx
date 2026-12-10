'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import type { CustomerDto, LeadListItemDto, Page } from '@toursaas/contracts';
import { AddLeadForm } from '@/components/AddLeadForm';
import { BackLink } from '@/components/BackLink';
import { Modal } from '@/components/Modal';
import { Badge, Button, Card, DataTable, EmptyState, ErrorNote, Field, Pager, Td, TextArea, Tr } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { digitsOnly, fmtDate, rupees, STATUS_LABEL, STATUS_TONE } from '@/lib/format';
import { useMe } from '@/lib/session';

const LEADS_LIMIT = 10;

export default function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { allowed } = useMe();
  const canEdit = allowed('customers', 'edit');

  const customer = useQuery({ queryKey: ['customer', id], queryFn: () => api<CustomerDto>(`/customers/${id}`), retry: false });
  const [leadPage, setLeadPage] = useState(1);
  const leads = useQuery({
    queryKey: ['leads', `customer-${id}`, leadPage],
    queryFn: () => api<Page<LeadListItemDto>>(`/leads?customer_id=${id}&limit=${LEADS_LIMIT}&page=${leadPage}`),
    placeholderData: keepPreviousData,
    enabled: allowed('leads', 'read'),
  });

  const [form, setForm] = useState({ name: '', email: '', city: '', notes: '' });
  const [saved, setSaved] = useState(false);
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (customer.data) setForm({ name: customer.data.name, email: customer.data.email, city: customer.data.city, notes: customer.data.notes });
  }, [customer.data]);

  const save = useMutation({
    mutationFn: () => api<CustomerDto>(`/customers/${id}`, { method: 'PUT', body: form }),
    onSuccess: (c) => {
      qc.setQueryData(['customer', id], c);
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['leads'] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  if (customer.isLoading) return <p className="text-slate-500">Loading…</p>;
  if (customer.error instanceof ApiError && customer.error.status === 404) {
    return (
      <Card>
        <p className="font-medium text-slate-800">We could not find this customer.</p>
        <div className="mt-3">
          <BackLink href="/customers">Back to customers</BackLink>
        </div>
      </Card>
    );
  }
  if (customer.isError) return <ErrorNote message={customer.error.message} />;
  const c = customer.data!;
  const dirty = form.name !== c.name || form.email !== c.email || form.city !== c.city || form.notes !== c.notes;
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (dirty) save.mutate();
  };

  return (
    <div className="space-y-5">
      <BackLink href="/customers">All customers</BackLink>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{c.name}</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {c.phone} · Customer since {fmtDate(c.created_at)}
          </p>
        </div>
        <div className="flex gap-2">
          <a href={`tel:${c.phone}`} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50">
            Call
          </a>
          <a
            href={`https://wa.me/${digitsOnly(c.phone)}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            WhatsApp
          </a>
          {allowed('leads', 'add') && <Button onClick={() => setAdding(true)}>+ New lead</Button>}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <h2 className="mb-3 font-semibold text-slate-900">Details</h2>
          <form onSubmit={submit} className="space-y-4">
            {save.isError && <ErrorNote message={save.error.message} />}
            <Field label="Name" value={form.name} onChange={set('name')} disabled={!canEdit} required minLength={2} />
            <Field label="Mobile number" value={c.phone} disabled hint="The number identifies the customer, so it cannot be changed." readOnly />
            <Field label="Email" type="email" value={form.email} onChange={set('email')} disabled={!canEdit} />
            <Field label="City" value={form.city} onChange={set('city')} disabled={!canEdit} />
            <TextArea label="Notes" rows={4} value={form.notes} onChange={set('notes')} disabled={!canEdit} />
            {canEdit && (
              <div className="flex items-center gap-3">
                <Button type="submit" disabled={!dirty || save.isPending}>
                  {save.isPending ? 'Saving…' : 'Save'}
                </Button>
                {saved && <span className="text-sm text-slate-600">Saved</span>}
              </div>
            )}
          </form>
        </Card>

        <div className="lg:col-span-3">
          <h2 className="mb-3 font-semibold text-slate-900">Leads</h2>
          {leads.isLoading && <p className="text-slate-500">Loading…</p>}
          {leads.data && leads.data.items.length === 0 && <EmptyState title="No leads for this customer yet" />}
          {leads.data && leads.data.items.length > 0 && (
            <DataTable headers={['Lead', 'Destination', 'Travel date', 'Nights', 'Budget', 'Status']} minWidth={560}>
              {leads.data.items.map((l) => (
                <Tr key={l.id} onClick={() => router.push(`/leads/${l.id}`)}>
                  <Td className="font-medium text-brand-700">{l.code}</Td>
                  <Td className="text-slate-900">{l.destination}</Td>
                  <Td>{fmtDate(l.travel_date)}</Td>
                  <Td>{l.nights ?? '—'}</Td>
                  <Td>{rupees(l.budget_paise)}</Td>
                  <Td><Badge tone={STATUS_TONE[l.status]}>{STATUS_LABEL[l.status]}</Badge></Td>
                </Tr>
              ))}
            </DataTable>
          )}
          {leads.data && <Pager page={leadPage} limit={LEADS_LIMIT} total={leads.data.total} onPage={setLeadPage} />}
        </div>
      </div>

      {adding && (
        <Modal title="New lead" onClose={() => setAdding(false)}>
          <AddLeadForm
            customer={{ id: c.id, name: c.name, phone: c.phone }}
            onDone={(lead) => {
              setAdding(false);
              router.push(`/leads/${lead.id}`);
            }}
          />
        </Modal>
      )}
    </div>
  );
}
