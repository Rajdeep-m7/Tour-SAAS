'use client';

import { PhoneField } from '@/components/PhoneField';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import type { CustomerDto, Page } from '@toursaas/contracts';
import { Modal } from '@/components/Modal';
import { Button, DataTable, EmptyState, ErrorNote, Field, PageHeader, Pager, Td, TextArea, Tr } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/format';
import { useMe } from '@/lib/session';

const LIMIT = 20;

export default function CustomersPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { allowed } = useMe();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const params = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
  if (q) params.set('q', q);
  const list = useQuery({
    queryKey: ['customers', params.toString()],
    queryFn: () => api<Page<CustomerDto>>(`/customers?${params}`),
    placeholderData: keepPreviousData,
  });

  const [form, setForm] = useState({ name: '', phone: '', email: '', city: '', notes: '' });
  const create = useMutation({
    mutationFn: () => api<CustomerDto>('/customers', { body: form }),
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: ['customers'] });
      setAdding(false);
      router.push(`/customers/${c.id}`);
    },
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };

  return (
    <>
      <PageHeader title="Customers" action={allowed('customers', 'add') && <Button onClick={() => setAdding(true)}>+ Add customer</Button>} />

      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, number, email or city"
          aria-label="Search customers"
          className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200 sm:max-w-sm"
        />
      </div>

      {list.isError && <ErrorNote message={list.error.message} />}
      {list.isLoading && <p className="text-slate-500">Loading…</p>}
      {list.data && list.data.items.length === 0 && (
        <EmptyState
          title={q ? 'No customers match your search' : 'No customers yet'}
          hint={q ? undefined : 'Customers are added automatically when you add a lead, or you can add one here.'}
        />
      )}
      {list.data && list.data.items.length > 0 && (
        <DataTable headers={['Name', 'Mobile', 'City', 'Email', 'Added']}>
          {list.data.items.map((c) => (
            <Tr key={c.id} onClick={() => router.push(`/customers/${c.id}`)}>
              <Td className="font-medium text-slate-900">{c.name}</Td>
              <Td>{c.phone}</Td>
              <Td>{c.city || '—'}</Td>
              <Td>{c.email || '—'}</Td>
              <Td className="whitespace-nowrap text-slate-500">{fmtDate(c.created_at)}</Td>
            </Tr>
          ))}
        </DataTable>
      )}
      {list.data && <Pager page={page} limit={LIMIT} total={list.data.total} onPage={setPage} />}

      {adding && (
        <Modal title="Add customer" onClose={() => setAdding(false)}>
          <form onSubmit={submit} className="space-y-4">
            {create.isError && <ErrorNote message={create.error.message} />}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" value={form.name} onChange={set('name')} required minLength={2} autoFocus />
              <PhoneField label="Mobile number" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} required />
              <Field label="Email" type="email" value={form.email} onChange={set('email')} />
              <Field label="City" value={form.city} onChange={set('city')} />
            </div>
            <TextArea label="Notes" rows={3} value={form.notes} onChange={set('notes')} />
            <Button type="submit" className="w-full" disabled={create.isPending}>
              {create.isPending ? 'Adding…' : 'Add customer'}
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}
