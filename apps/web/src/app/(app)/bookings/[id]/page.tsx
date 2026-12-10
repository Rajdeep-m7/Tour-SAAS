'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { PAYMENT_MODES, PAYMENT_MODE_LABEL, type BookingDto, type InstalmentInput, type PaymentMode } from '@toursaas/contracts';
import { BackLink } from '@/components/BackLink';
import { Modal } from '@/components/Modal';
import { Badge, Button, Card, ErrorNote, Field, Select, TextArea } from '@/components/ui';
import { api } from '@/lib/api';
import {
  BOOKING_STATUS_LABEL, BOOKING_STATUS_TONE, digitsOnly, fmtDate, fromPaiseInput, PAYMENT_STATUS_LABEL, PAYMENT_STATUS_TONE, rupees, todayInput, toPaiseInput,
} from '@/lib/format';
import { useMe } from '@/lib/session';

const Stat = ({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) => (
  <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
    <p className={`mt-1 text-xl font-bold ${tone ?? 'text-slate-900'}`}>{value}</p>
  </div>
);

export default function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { allowed } = useMe();
  const q = useQuery({ queryKey: ['booking', id], queryFn: () => api<BookingDto>(`/bookings/${id}`), retry: false });
  const [modal, setModal] = useState<'pay' | 'plan' | 'cancel' | null>(null);
  const [notes, setNotes] = useState<string | null>(null);

  const apply = (d: BookingDto) => {
    qc.setQueryData(['booking', id], d);
    qc.invalidateQueries({ queryKey: ['bookings'] });
    setModal(null);
  };
  const complete = useMutation({ mutationFn: () => api<BookingDto>(`/bookings/${id}/complete`, { method: 'POST', body: {} }), onSuccess: apply });
  const saveNotes = useMutation({
    mutationFn: () => api<BookingDto>(`/bookings/${id}`, { method: 'PUT', body: { notes } }),
    onSuccess: (d) => { apply(d); setNotes(null); },
  });
  const unpay = useMutation({ mutationFn: (pid: string) => api<BookingDto>(`/bookings/${id}/payments/${pid}`, { method: 'DELETE' }), onSuccess: apply });

  if (q.isError) return <ErrorNote message={q.error.message} />;
  if (!q.data) return <p className="text-slate-500">Loading…</p>;
  const b = q.data;
  const canEdit = allowed('bookings', 'edit') && b.status !== 'cancelled';
  const canDelete = allowed('bookings', 'delete') && b.status !== 'cancelled';
  const pct = b.total_paise ? Math.min(100, Math.round((b.paid_paise / b.total_paise) * 100)) : 0;
  const travellers = `${b.adults} adult${b.adults > 1 ? 's' : ''}${b.children ? `, ${b.children} child${b.children > 1 ? 'ren' : ''}` : ''}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <BackLink href="/bookings">All bookings</BackLink>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{b.title} <span className="text-base font-normal text-slate-400">· {b.code}</span></h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            {b.customer_name} · {b.destination_name} · {b.nights} night{b.nights > 1 ? 's' : ''} · {travellers}
            <Badge tone={BOOKING_STATUS_TONE[b.status]}>{BOOKING_STATUS_LABEL[b.status]}</Badge>
            {b.status !== 'cancelled' && <Badge tone={b.overdue ? 'red' : PAYMENT_STATUS_TONE[b.payment_status]}>{b.overdue ? 'Payment overdue' : PAYMENT_STATUS_LABEL[b.payment_status]}</Badge>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {digitsOnly(b.customer_phone) && <a href={`tel:${b.customer_phone}`} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50">Call</a>}
          <Link href={`/itineraries/${b.itinerary_id}`} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50">Itinerary {b.itinerary_code}</Link>
          {canEdit && b.balance_paise > 0 && <Button onClick={() => setModal('pay')}>+ Record payment</Button>}
        </div>
      </div>

      {b.status === 'cancelled' && <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">This booking was cancelled: {b.cancel_reason}</p>}
      {(complete.isError || unpay.isError) && <ErrorNote message={(complete.error ?? unpay.error)!.message} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total" value={rupees(b.total_paise)} />
        <Stat label="Paid" value={rupees(b.paid_paise)} />
        <Stat label="Balance" value={rupees(b.balance_paise)} tone={b.overdue ? 'text-red-700' : undefined} />
        <Stat
          label={b.overdue ? 'Overdue since' : 'Next payment'}
          value={b.next_due_date ? <>{fmtDate(b.next_due_date)}<span className="ml-2 text-sm font-medium text-slate-500">{rupees(b.next_due_paise)}</span></> : '—'}
          tone={b.overdue ? 'text-red-700' : undefined}
        />
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Paid so far">
        <div className="h-full rounded-full bg-brand-600" style={{ width: `${pct}%` }} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Payment schedule</h2>
            {canEdit && <Button variant="secondary" onClick={() => setModal('plan')}>Edit schedule</Button>}
          </div>
          {b.schedule.length === 0 ? <p className="text-sm text-slate-500">No schedule set.</p> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {b.schedule.map((s, i) => {
                const done = s.paid_paise >= s.amount_paise;
                return (
                  <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                    <div>
                      <p className="font-medium text-slate-900">{s.label}</p>
                      <p className={`text-xs ${s.overdue ? 'font-medium text-red-700' : 'text-slate-500'}`}>{s.due_date ? `Due ${fmtDate(s.due_date)}` : 'No due date'}{s.overdue && ' · overdue'}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-slate-900">{rupees(s.amount_paise)}</p>
                      <p className={`text-xs ${done ? 'text-slate-700' : 'text-slate-500'}`}>{done ? 'Paid' : s.paid_paise > 0 ? `${rupees(s.paid_paise)} paid` : 'Not paid'}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="mb-3 font-semibold text-slate-900">Payments received</h2>
          {b.payments.length === 0 ? <p className="text-sm text-slate-500">No payments yet.</p> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {b.payments.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{rupees(p.amount_paise)} <span className="font-normal text-slate-500">· {PAYMENT_MODE_LABEL[p.mode]}{p.reference && ` · ${p.reference}`}</span></p>
                    <p className="text-xs text-slate-500">{fmtDate(p.paid_on)}{p.recorded_by_name && ` · recorded by ${p.recorded_by_name}`}</p>
                    {p.note && <p className="mt-0.5 text-xs text-slate-600">{p.note}</p>}
                  </div>
                  {canDelete && (
                    <button type="button" disabled={unpay.isPending} className="shrink-0 text-xs text-red-700 hover:underline disabled:opacity-50"
                      onClick={() => { if (window.confirm('Remove this payment? The balance will go back up.')) unpay.mutate(p.id); }}>
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">Notes</h2>
          {canEdit && notes === null && <Button variant="ghost" onClick={() => setNotes(b.notes)}>Edit</Button>}
        </div>
        {notes === null ? (
          <p className="whitespace-pre-line text-sm text-slate-600">{b.notes || 'No notes.'}</p>
        ) : (
          <div className="space-y-3">
            <TextArea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
            {saveNotes.isError && <ErrorNote message={saveNotes.error.message} />}
            <div className="flex gap-2">
              <Button onClick={() => saveNotes.mutate()} disabled={saveNotes.isPending}>{saveNotes.isPending ? 'Saving…' : 'Save notes'}</Button>
              <Button variant="ghost" onClick={() => setNotes(null)}>Cancel</Button>
            </div>
          </div>
        )}
      </Card>

      {canEdit && (
        <div className="flex flex-wrap justify-end gap-2">
          {b.status === 'confirmed' && <Button variant="success" disabled={complete.isPending} onClick={() => complete.mutate()}>Mark trip completed</Button>}
          {b.status === 'confirmed' && <Button variant="danger" onClick={() => setModal('cancel')}>Cancel booking</Button>}
        </div>
      )}

      {modal === 'pay' && <PaymentForm b={b} onDone={apply} onClose={() => setModal(null)} />}
      {modal === 'plan' && <PlanForm b={b} onDone={apply} onClose={() => setModal(null)} />}
      {modal === 'cancel' && <CancelForm b={b} onDone={apply} onClose={() => setModal(null)} />}
    </div>
  );
}

interface FormProps { b: BookingDto; onDone: (d: BookingDto) => void; onClose: () => void }

function PaymentForm({ b, onDone, onClose }: FormProps) {
  const suggest = b.next_due_paise > 0 ? b.next_due_paise : b.balance_paise;
  const [amount, setAmount] = useState(fromPaiseInput(suggest));
  const [paidOn, setPaidOn] = useState(todayInput());
  const [mode, setMode] = useState<PaymentMode>('upi');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const paise = toPaiseInput(amount);
  const save = useMutation({
    mutationFn: () => api<BookingDto>(`/bookings/${b.id}/payments`, { body: { amount_paise: paise, paid_on: paidOn, mode, reference, note } }),
    onSuccess: onDone,
  });
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };
  const tooMuch = paise > b.balance_paise;
  return (
    <Modal title="Record payment" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">Balance due <strong className="text-slate-900">{rupees(b.balance_paise)}</strong> of {rupees(b.total_paise)}</p>
        {tooMuch && (
          <p role="alert" className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800">
            ⚠ Warning: this is more than the amount still due. The payment will not be accepted.
          </p>
        )}
        {save.isError && <ErrorNote message={save.error.message} />}
        <Field label="Amount received (₹)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus error={tooMuch ? `${rupees(paise)} is more than the balance due. You can receive at most ${rupees(b.balance_paise)}.` : undefined} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date received" type="date" value={paidOn} max={todayInput()} onChange={(e) => setPaidOn(e.target.value)} required />
          <Select label="Paid by" value={mode} onChange={(e) => setMode(e.target.value as PaymentMode)}>
            {PAYMENT_MODES.map((m) => <option key={m} value={m}>{PAYMENT_MODE_LABEL[m]}</option>)}
          </Select>
        </div>
        <Field label="Reference (optional)" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} hint="UPI transaction id, cheque number…" />
        <Field label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
        <Button type="submit" className="w-full" disabled={save.isPending || paise <= 0 || tooMuch || !paidOn}>{save.isPending ? 'Saving…' : 'Save payment'}</Button>
      </form>
    </Modal>
  );
}

interface Row { label: string; due: string; amount: string }

function PlanForm({ b, onDone, onClose }: FormProps) {
  const [total, setTotal] = useState(fromPaiseInput(b.total_paise));
  const [rows, setRows] = useState<Row[]>(b.schedule.map((s) => ({ label: s.label, due: s.due_date ?? '', amount: fromPaiseInput(s.amount_paise) })));
  const totalPaise = toPaiseInput(total);
  const sum = rows.reduce((n, r) => n + toPaiseInput(r.amount), 0);
  const schedule: InstalmentInput[] = rows.map((r) => ({ label: r.label.trim(), due_date: r.due || null, amount_paise: toPaiseInput(r.amount) }));
  const valid = totalPaise >= b.paid_paise && totalPaise > 0 && rows.length > 0 && schedule.every((s) => s.label && s.amount_paise > 0) && sum === totalPaise;
  const save = useMutation({
    mutationFn: () => api<BookingDto>(`/bookings/${b.id}`, { method: 'PUT', body: { total_paise: totalPaise, schedule } }),
    onSuccess: onDone,
  });
  const set = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const diff = totalPaise - sum;
  return (
    <Modal title="Edit payment schedule" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-4">
        {save.isError && <ErrorNote message={save.error.message} />}
        <Field label="Booking total (₹)" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} hint={b.paid_paise ? `Already paid ${rupees(b.paid_paise)}, so the total cannot be lower.` : undefined} required />
        <div className="space-y-3">
          {rows.map((r, i) => (
            <div key={i} className="rounded-lg border border-slate-200 p-3">
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <Field label="Name" value={r.label} onChange={(e) => set(i, { label: e.target.value })} maxLength={40} />
                <Field label="Amount (₹)" inputMode="decimal" value={r.amount} onChange={(e) => set(i, { amount: e.target.value })} />
              </div>
              <div className="mt-3 flex items-end justify-between gap-3">
                <Field label="Due date" type="date" value={r.due} onChange={(e) => set(i, { due: e.target.value })} />
                <Button type="button" variant="ghost" onClick={() => setRows(rows.filter((_, j) => j !== i))} disabled={rows.length === 1}>Remove</Button>
              </div>
            </div>
          ))}
          {rows.length < 12 && <Button type="button" variant="secondary" onClick={() => setRows([...rows, { label: '', due: '', amount: diff > 0 ? fromPaiseInput(diff) : '' }])}>+ Add payment</Button>}
        </div>
        <p className={`rounded-lg px-3 py-2 text-sm ${diff === 0 ? 'bg-slate-100 text-slate-700' : 'bg-slate-100 font-medium text-slate-900'}`}>
          {diff === 0 ? `Payments add up to ${rupees(totalPaise)}.` : diff > 0 ? `${rupees(diff)} still to be placed in a payment.` : `Payments are ${rupees(-diff)} over the total.`}
        </p>
        <Button type="submit" className="w-full" disabled={!valid || save.isPending}>{save.isPending ? 'Saving…' : 'Save schedule'}</Button>
      </form>
    </Modal>
  );
}

function CancelForm({ b, onDone, onClose }: FormProps) {
  const [reason, setReason] = useState('');
  const save = useMutation({ mutationFn: () => api<BookingDto>(`/bookings/${b.id}/cancel`, { body: { reason } }), onSuccess: onDone });
  return (
    <Modal title="Cancel this booking?" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-4">
        <p className="text-sm text-slate-600">
          {b.code} will be locked: no more payments or edits.
          {b.paid_paise > 0 && ` ${rupees(b.paid_paise)} has been received. Refunds are not tracked here, so settle that with the customer separately.`}
        </p>
        {save.isError && <ErrorNote message={save.error.message} />}
        <TextArea label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={300} required autoFocus />
        <div className="flex gap-2">
          <Button type="submit" variant="danger" disabled={save.isPending || reason.trim().length < 2}>{save.isPending ? 'Cancelling…' : 'Cancel booking'}</Button>
          <Button type="button" variant="ghost" onClick={onClose}>Keep booking</Button>
        </div>
      </form>
    </Modal>
  );
}
