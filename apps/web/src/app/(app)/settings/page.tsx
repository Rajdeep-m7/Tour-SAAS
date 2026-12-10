'use client';

import { PhoneField } from '@/components/PhoneField';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import type { AgencyProfileDto } from '@toursaas/contracts';
import { Button, Card, ErrorNote, Field, PageHeader, TextArea } from '@/components/ui';
import { api } from '@/lib/api';
import { useMe } from '@/lib/session';

type Key = keyof AgencyProfileDto;

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <Card>
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      {hint && <p className="mb-4 mt-0.5 text-sm text-slate-500">{hint}</p>}
      {!hint && <div className="mb-4" />}
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </Card>
  );
}

export default function SettingsPage() {
  const qc = useQueryClient();
  const { allowed } = useMe();
  const canEdit = allowed('settings', 'edit');

  const saved = useQuery({ queryKey: ['agency'], queryFn: () => api<AgencyProfileDto>('/settings/agency') });
  const [form, setForm] = useState<AgencyProfileDto | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (saved.data) setForm(saved.data);
  }, [saved.data]);

  const save = useMutation({
    mutationFn: (patch: Partial<AgencyProfileDto>) => api<AgencyProfileDto>('/settings/agency', { method: 'PUT', body: patch }),
    onSuccess: (data) => {
      qc.setQueryData(['agency'], data);
      qc.invalidateQueries({ queryKey: ['me'] }); // the agency name is shown in the menu
      setNote('Saved');
      setTimeout(() => setNote(''), 2500);
    },
  });

  if (saved.isLoading || !form) return <p className="text-slate-500">Loading…</p>;
  if (saved.isError) return <ErrorNote message={saved.error.message} />;
  const base = saved.data!;

  const set = (k: Key) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const changed = (Object.keys(form) as Key[]).filter((k) => form[k] !== base[k]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!form || changed.length === 0) return;
    const patch = Object.fromEntries(changed.map((k) => [k, form[k]]));
    setNote('');
    save.mutate(patch);
  }

  const f = (k: Key, label: string, extra: { hint?: string; placeholder?: string; type?: string } = {}) => (
    <Field label={label} value={form[k]} onChange={set(k)} disabled={!canEdit} {...extra} />
  );
  const color = /^#[0-9a-fA-F]{6}$/.test(form.brand_color) ? form.brand_color : '#0F62AB';

  return (
    <form onSubmit={submit} className="space-y-5 pb-24">
      <PageHeader title="Settings" />

      <Section title="Agency" hint="Shown on your itineraries and share pages.">
        {f('name', 'Agency name')}
        <PhoneField label="Phone" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} disabled={!canEdit} />
        {f('email', 'Email', { type: 'email' })}
        {f('website', 'Website', { placeholder: 'https://' })}
        <div className="sm:col-span-2">{f('address', 'Address')}</div>
      </Section>

      <Section title="Branding" hint="Your logo and colour appear on share pages. Logo upload comes with the picture library; for now paste a link.">
        {f('logo_url', 'Logo link', { placeholder: 'https://…/logo.png' })}
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Brand colour</span>
          <div className="flex gap-2">
            <input
              type="color"
              aria-label="Pick colour"
              value={color}
              disabled={!canEdit}
              onChange={set('brand_color')}
              className="h-11 w-14 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
            />
            <input
              value={form.brand_color}
              onChange={set('brand_color')}
              disabled={!canEdit}
              placeholder="#0F62AB"
              className="min-h-11 flex-1 rounded-lg border border-slate-300 px-3 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
            />
          </div>
        </label>
        <div className="overflow-hidden rounded-xl border border-slate-200 sm:col-span-2">
          <div className="flex items-center gap-3 px-4 py-3 text-white" style={{ background: color }}>
            {form.logo_url && (
              <img src={form.logo_url} alt="" className="h-8 max-w-24 rounded bg-white object-contain p-0.5" onError={(e) => (e.currentTarget.style.display = 'none')} />
            )}
            <span className="font-semibold">{form.name || 'Your agency'}</span>
          </div>
          <p className="bg-white px-4 py-3 text-sm text-slate-500">Preview of the top of a share page.</p>
        </div>
      </Section>

      <Section title="Tax and payment details" hint="Printed on quotations and invoices. Use the tax name that applies to you.">
        {f('tax_label', 'Tax name', { placeholder: 'GST', hint: 'Your choice: GST, VAT, none…' })}
        {f('tax_id', 'Tax number')}
        {f('bank_name', 'Bank')}
        {f('account_holder', 'Account holder')}
        {f('account_number', 'Account number', { type: 'text' })}
        {f('ifsc', 'IFSC')}
        {f('upi_id', 'UPI ID', { placeholder: 'name@bank' })}
      </Section>

      <Section title="Defaults for new itineraries" hint="Copied into each new itinerary. You can change them per itinerary.">
        <TextArea label="Inclusions" value={form.inclusions} onChange={set('inclusions')} disabled={!canEdit} />
        <TextArea label="Exclusions" value={form.exclusions} onChange={set('exclusions')} disabled={!canEdit} />
        <TextArea label="Terms and conditions" value={form.terms} onChange={set('terms')} disabled={!canEdit} />
        <TextArea label="Cancellation policy" value={form.cancellation_policy} onChange={set('cancellation_policy')} disabled={!canEdit} />
      </Section>

      {canEdit && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:left-60">
          <div className="mx-auto flex max-w-6xl items-center justify-end gap-3">
            {save.isError && <span className="text-sm text-red-700">{save.error.message}</span>}
            {note && <span className="text-sm text-slate-600">{note}</span>}
            {!note && !save.isError && changed.length > 0 && <span className="text-sm text-slate-500">Unsaved changes</span>}
            <Button type="submit" disabled={save.isPending || changed.length === 0}>
              {save.isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
