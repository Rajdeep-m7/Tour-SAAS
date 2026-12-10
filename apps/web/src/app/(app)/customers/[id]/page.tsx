'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import type { BookingListItemDto, CustomerDto, ItineraryListItemDto, LeadListItemDto, Page } from '@toursaas/contracts';
import { AddLeadForm } from '@/components/AddLeadForm';
import { BackLink } from '@/components/BackLink';
import { Modal } from '@/components/Modal';
import { Badge, Button, Card, DataTable, EmptyState, ErrorNote, Field, Pager, Td, TextArea, Tr } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { BOOKING_STATUS_LABEL, BOOKING_STATUS_TONE, digitsOnly, fmtDate, ITINERARY_STATUS_LABEL, ITINERARY_STATUS_TONE, PAYMENT_STATUS_LABEL, PAYMENT_STATUS_TONE, rupees, STATUS_LABEL, STATUS_TONE } from '@/lib/format';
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

  const phone = customer.data?.phone;
  const trips = useQuery({
    queryKey: ['itineraries', 'customer', phone],
    queryFn: () => api<Page<ItineraryListItemDto>>(`/itineraries?q=${encodeURIComponent(phone!)}&limit=50`),
    enabled: !!phone && allowed('itineraries', 'read'),
  });
  const bookings = useQuery({
    queryKey: ['bookings', 'customer', phone],
    queryFn: () => api<Page<BookingListItemDto>>(`/bookings?q=${encodeURIComponent(phone!)}&limit=50`),
    enabled: !!phone && allowed('bookings', 'read'),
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

  const initials = c.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
  const booked = bookings.data?.items.filter((b) => b.status !== 'cancelled') ?? [];
  const stats = [
    { label: 'Leads', value: leads.data ? String(leads.data.total) : '–' },
    { label: 'Itineraries', value: trips.data ? String(trips.data.total) : '–' },
    { label: 'Bookings', value: bookings.data ? String(bookings.data.total) : '–' },
    { label: 'Booked value', value: bookings.data ? rupees(booked.reduce((n, b) => n + b.total_paise, 0)) : '–' },
    { label: 'Balance due', value: bookings.data ? rupees(booked.reduce((n, b) => n + b.balance_paise, 0)) : '–' },
  ];
  const link = 'inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50';

  return (
    <div className="w-full space-y-6">
      <BackLink href="/customers">All customers</BackLink>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-100 text-lg font-bold text-brand-800">{initials}</span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{c.name}</h1>
              <p className="mt-0.5 text-sm text-slate-500">
                {c.phone}{c.city ? ` · ${c.city}` : ''}{c.email ? ` · ${c.email}` : ''}
              </p>
              <p className="text-xs text-slate-400">Customer since {fmtDate(c.created_at)}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={`tel:${c.phone}`} className={link}>Call</a>
            <a href={`https://wa.me/${digitsOnly(c.phone)}`} target="_blank" rel="noreferrer" className={link}>WhatsApp</a>
            {allowed('itineraries', 'add') && <Link href={`/itineraries/new?name=${encodeURIComponent(c.name)}&phone=${encodeURIComponent(c.phone)}`} className={link}>+ Itinerary</Link>}
            {allowed('leads', 'add') && <Button onClick={() => setAdding(true)}>+ New lead</Button>}
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-3 xl:grid-cols-5">
          {stats.map((t) => (
            <div key={t.label} className="rounded-xl bg-slate-50 px-4 py-3">
              <dt className="text-xs font-medium text-slate-500">{t.label}</dt>
              <dd className="mt-0.5 text-xl font-bold text-slate-900">{t.value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card className="p-5 sm:p-6">
          <h2 className="mb-4 text-base font-semibold text-slate-900">Details</h2>
          <form onSubmit={submit} className="space-y-4">
            {save.isError && <ErrorNote message={save.error.message} />}
            <Field label="Name" value={form.name} onChange={set('name')} disabled={!canEdit} required minLength={2} />
            <Field label="Mobile number" value={c.phone} disabled hint="The number identifies the customer, so it cannot be changed." readOnly />
            <Field label="Email" type="email" value={form.email} onChange={set('email')} disabled={!canEdit} />
            <Field label="City" value={form.city} onChange={set('city')} disabled={!canEdit} />
            <TextArea label="Notes" rows={4} value={form.notes} onChange={set('notes')} disabled={!canEdit} />
            {canEdit && (
              <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
                <Button type="submit" disabled={!dirty || save.isPending}>{save.isPending ? 'Saving…' : 'Save changes'}</Button>
                {saved && <span className="text-sm text-green-700">Saved</span>}
              </div>
            )}
          </form>
        </Card>

        <div className="space-y-6">
          <section>
            <h2 className="mb-3 text-base font-semibold text-slate-900">Leads</h2>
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
          </section>

          {allowed('itineraries', 'read') && (
            <section>
              <h2 className="mb-3 text-base font-semibold text-slate-900">Itineraries</h2>
              {trips.isLoading && <p className="text-slate-500">Loading…</p>}
              {trips.data && trips.data.items.length === 0 && <EmptyState title="No itineraries for this customer yet" />}
              {trips.data && trips.data.items.length > 0 && (
                <DataTable headers={['Code', 'Trip', 'Travel date', 'Nights', 'From', 'Status']} minWidth={560}>
                  {trips.data.items.map((t) => (
                    <Tr key={t.id} onClick={() => router.push(`/itineraries/${t.id}`)}>
                      <Td className="font-medium text-brand-700">{t.code}</Td>
                      <Td className="text-slate-900">{t.title}</Td>
                      <Td>{fmtDate(t.start_date)}</Td>
                      <Td>{t.nights}</Td>
                      <Td>{rupees(t.from_paise)}</Td>
                      <Td><Badge tone={ITINERARY_STATUS_TONE[t.status] ?? 'slate'}>{ITINERARY_STATUS_LABEL[t.status] ?? t.status}</Badge></Td>
                    </Tr>
                  ))}
                </DataTable>
              )}
            </section>
          )}

          {allowed('bookings', 'read') && (
            <section>
              <h2 className="mb-3 text-base font-semibold text-slate-900">Bookings and payments</h2>
              {bookings.isLoading && <p className="text-slate-500">Loading…</p>}
              {bookings.data && bookings.data.items.length === 0 && <EmptyState title="No bookings for this customer yet" hint="Approve an itinerary, then create the booking from it." />}
              {bookings.data && bookings.data.items.length > 0 && (
                <DataTable headers={['Booking', 'Trip', 'Total', 'Paid', 'Balance', 'Payment', 'Status']} minWidth={680}>
                  {bookings.data.items.map((b) => (
                    <Tr key={b.id} onClick={() => router.push(`/bookings/${b.id}`)}>
                      <Td className="font-medium text-brand-700">{b.code}</Td>
                      <Td className="text-slate-900">{b.title}</Td>
                      <Td>{rupees(b.total_paise)}</Td>
                      <Td>{rupees(b.paid_paise)}</Td>
                      <Td>{rupees(b.balance_paise)}</Td>
                      <Td><Badge tone={PAYMENT_STATUS_TONE[b.overdue ? 'overdue' : b.payment_status] ?? 'slate'}>{PAYMENT_STATUS_LABEL[b.overdue ? 'overdue' : b.payment_status] ?? b.payment_status}</Badge></Td>
                      <Td><Badge tone={BOOKING_STATUS_TONE[b.status] ?? 'slate'}>{BOOKING_STATUS_LABEL[b.status] ?? b.status}</Badge></Td>
                    </Tr>
                  ))}
                </DataTable>
              )}
            </section>
          )}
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
