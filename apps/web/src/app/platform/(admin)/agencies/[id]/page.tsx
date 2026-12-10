'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { PAYMENT_METHODS, PLAN_KEYS, type AgencyDetailDto, type LimitOverride, type PaymentMethod, type PlanKey } from '@toursaas/contracts';
import { BackLink } from '@/components/BackLink';
import { Badge, Button, Card, ErrorNote, Field, Select } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { fmtDate, fmtDateTime, rupees, toPaiseInput } from '@/lib/format';
import { AGENCY_STATUS_LABEL, AGENCY_STATUS_TONE, AUDIT_ACTION_LABEL, AUDIT_ACTION_TONE, MEMBER_STATUS_TONE, PAYMENT_METHOD_LABEL, ROLE_LABEL, lastSeen, planName } from '@/lib/platform';

/** A date as the agency would read it: the day in India, as YYYY-MM-DD. */
const istDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const dayFromNow = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

/** A YYYY-MM-DD day plus `n` days, as YYYY-MM-DD (no time zones involved). */
const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export default function AgencyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['platform', 'agency', id], queryFn: () => api<AgencyDetailDto>(`/platform/agencies/${id}`), retry: false });

  const done = (fresh: AgencyDetailDto) => {
    qc.setQueryData(['platform', 'agency', id], fresh);
    void qc.invalidateQueries({ queryKey: ['platform', 'agencies'] });
    void qc.invalidateQueries({ queryKey: ['platform', 'audit'] });
  };

  if (q.isLoading) return <p className="text-slate-500">Loading…</p>;
  if (q.error instanceof ApiError && q.error.status === 404) {
    return (
      <Card>
        <p className="font-medium text-slate-800">We could not find this agency.</p>
        <div className="mt-3"><BackLink href="/platform/agencies">Back to agencies</BackLink></div>
      </Card>
    );
  }
  if (q.isError || !q.data) return <ErrorNote message={q.error?.message ?? 'Something went wrong'} />;
  const a = q.data;

  return (
    <div className="space-y-5">
      <BackLink href="/platform/agencies">All agencies</BackLink>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{a.name}</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {a.members} member{a.members === 1 ? '' : 's'} · joined {fmtDate(a.created_at)}
            {a.code_prefix ? ` · numbers start with ${a.code_prefix}` : ''}
            {' · last sign-in '}{lastSeen(a.last_login_at).toLowerCase()}
          </p>
        </div>
        <Badge tone={AGENCY_STATUS_TONE[a.status]}>{AGENCY_STATUS_LABEL[a.status]}</Badge>
      </div>

      {a.plan_expired && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Paid days ran out on {fmtDate(a.plan_ends_at)}. This agency is on Free limits until you extend them.
        </p>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          ['Leads', String(a.usage.leads)],
          ['Itineraries', String(a.usage.itineraries)],
          ['Bookings', String(a.usage.bookings)],
          ['Booked', rupees(a.usage.booked_paise)],
          ['Collected', rupees(a.usage.collected_paise)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-sm font-medium text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <PlanCard a={a} onDone={done} />
        <PaymentCard a={a} onDone={done} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <LimitsCard a={a} onDone={done} />
        <StatusCard a={a} onDone={done} />
      </div>

      <TeamCard a={a} onDone={done} />

      <div className="grid gap-5 lg:grid-cols-2">
        <NoteCard a={a} onDone={done} />
        <RenameCard a={a} onDone={done} />
      </div>

      <Card>
        <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="font-semibold text-slate-900">Recent changes</h2>
          <Link href={`/platform/audit?org_id=${a.id}`} className="text-sm text-brand-700 hover:underline">Full log</Link>
        </div>
        {a.recent_audit.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing yet. Plan and status changes you make appear here.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {a.recent_audit.map((e) => (
              <li key={e.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
                <div>
                  <p className="flex flex-wrap items-center gap-2 text-slate-900">
                    <Badge tone={AUDIT_ACTION_TONE[e.action]}>{AUDIT_ACTION_LABEL[e.action]}</Badge>
                    {e.summary}
                  </p>
                  {e.note && <p className="mt-1 text-slate-600">“{e.note}”</p>}
                </div>
                <p className="text-xs text-slate-500">{fmtDateTime(e.at)} · {e.by}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function PlanCard({ a, onDone }: { a: AgencyDetailDto; onDone: (d: AgencyDetailDto) => void }) {
  const [plan, setPlan] = useState<PlanKey>(a.plan);
  const [endsAt, setEndsAt] = useState(a.plan_ends_at ? istDay(a.plan_ends_at) : '');
  // Show what is saved again if the page reloads its data after a save.
  useEffect(() => {
    setPlan(a.plan);
    setEndsAt(a.plan_ends_at ? istDay(a.plan_ends_at) : '');
  }, [a.plan, a.plan_ends_at]);

  const save = useMutation({
    mutationFn: () => api<AgencyDetailDto>(`/platform/agencies/${a.id}/plan`, { method: 'PUT', body: { plan, ends_at: plan === 'free' ? null : endsAt } }),
    onSuccess: onDone,
  });
  const changed = plan !== a.plan || (plan !== 'free' && endsAt !== (a.plan_ends_at ? istDay(a.plan_ends_at) : ''));

  const pickPlan = (p: PlanKey) => {
    setPlan(p);
    // A paid plan needs an end date; offer 30 days from today to start from.
    if (p !== 'free' && !endsAt) setEndsAt(dayFromNow(30));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };

  return (
    <Card>
      <h2 className="mb-4 border-b border-slate-200 pb-3 font-semibold text-slate-900">Plan</h2>
      <p className="mb-4 text-sm text-slate-600">
        Now: <span className="font-medium text-slate-900">{planName(a.plan)}</span>
        {a.plan !== 'free' && a.plan_ends_at && <> until {fmtDate(a.plan_ends_at)}</>}
      </p>
      {a.plan_expired && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          The paid days ran out, so this agency is on Free limits until you extend them.
        </p>
      )}
      <form onSubmit={submit} className="space-y-4">
        <Select label="Plan" value={plan} onChange={(e) => pickPlan(e.target.value as PlanKey)}>
          {PLAN_KEYS.map((p) => <option key={p} value={p}>{planName(p)}</option>)}
        </Select>
        {plan !== 'free' && (
          <>
            <Field label="Paid days end on" type="date" min={dayFromNow(1)} value={endsAt} onChange={(e) => setEndsAt(e.target.value)} required hint="The agency keeps this plan through the end of that day." />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-500">Extend by</span>
              {[30, 90, 365].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setEndsAt(addDays(endsAt && endsAt > dayFromNow(0) ? endsAt : dayFromNow(0), n))}
                  className="rounded-full border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50"
                >
                  +{n === 365 ? '1 year' : `${n} days`}
                </button>
              ))}
            </div>
          </>
        )}
        {save.isError && <ErrorNote message={save.error.message} />}
        <Button type="submit" disabled={save.isPending || !changed || (plan !== 'free' && !endsAt)}>
          {save.isPending ? 'Saving…' : 'Save plan'}
        </Button>
        {save.isSuccess && !changed && <span className="ml-3 text-sm text-green-700">Saved</span>}
      </form>
    </Card>
  );
}

function StatusCard({ a, onDone }: { a: AgencyDetailDto; onDone: (d: AgencyDetailDto) => void }) {
  const [text, setText] = useState('');
  const suspended = a.status === 'suspended';
  const act = useMutation({
    mutationFn: () =>
      suspended
        ? api<AgencyDetailDto>(`/platform/agencies/${a.id}/reactivate`, { body: text.trim() ? { note: text.trim() } : {} })
        : api<AgencyDetailDto>(`/platform/agencies/${a.id}/suspend`, { body: { reason: text.trim() } }),
    onSuccess: (d) => {
      setText('');
      onDone(d);
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    act.mutate();
  };

  return (
    <Card>
      <h2 className="mb-4 border-b border-slate-200 pb-3 font-semibold text-slate-900">Access</h2>
      <p className="mb-4 text-sm text-slate-600">
        {suspended
          ? 'This agency is suspended. Nobody in it can use the app until you reactivate it.'
          : 'This agency is active. Suspending stops everyone in it at their next click; their data is kept.'}
      </p>
      <form onSubmit={submit} className="space-y-4">
        <Field
          label={suspended ? 'Note (optional)' : 'Why are you suspending it?'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={suspended ? 'Paid by UPI on 12 Mar' : 'Payment bounced'}
          maxLength={300}
          required={!suspended}
        />
        {act.isError && <ErrorNote message={act.error.message} />}
        {suspended ? (
          <Button type="submit" variant="success" disabled={act.isPending}>{act.isPending ? 'Reactivating…' : 'Reactivate agency'}</Button>
        ) : (
          <Button type="submit" variant="danger" disabled={act.isPending || text.trim().length < 3}>{act.isPending ? 'Suspending…' : 'Suspend agency'}</Button>
        )}
      </form>
    </Card>
  );
}

const EXTEND_CHOICES = [30, 90, 365];

function PaymentCard({ a, onDone }: { a: AgencyDetailDto; onDone: (d: AgencyDetailDto) => void }) {
  const [plan, setPlan] = useState<'individual' | 'enterprise'>(a.plan === 'enterprise' ? 'enterprise' : 'individual');
  const [amount, setAmount] = useState('');
  const [paidOn, setPaidOn] = useState(dayFromNow(0));
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [reference, setReference] = useState('');
  const [days, setDays] = useState('30');
  const qc = useQueryClient();

  const paise = toPaiseInput(amount);
  const nDays = Number(days);
  const valid = paise > 0 && Number.isInteger(nDays) && nDays >= 1 && nDays <= 1095 && !!paidOn;
  const save = useMutation({
    mutationFn: () =>
      api<AgencyDetailDto>(`/platform/agencies/${a.id}/payments`, {
        method: 'POST',
        body: { plan, amount_paise: paise, paid_on: paidOn, method, extend_days: nDays, ...(reference.trim() ? { reference: reference.trim() } : {}) },
      }),
    onSuccess: (d) => {
      setAmount('');
      setReference('');
      onDone(d);
      void qc.invalidateQueries({ queryKey: ['platform', 'revenue'] });
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };

  return (
    <Card>
      <h2 className="mb-4 border-b border-slate-200 pb-3 font-semibold text-slate-900">Record a payment</h2>
      <p className="mb-4 text-sm text-slate-600">Saving gives the agency the paid days at once. Days still left on the same plan are kept.</p>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Plan bought" value={plan} onChange={(e) => setPlan(e.target.value as 'individual' | 'enterprise')}>
            <option value="individual">{planName('individual')}</option>
            <option value="enterprise">{planName('enterprise')}</option>
          </Select>
          <Field label="Amount received (₹)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="1500" required />
          <Field label="Paid on" type="date" max={dayFromNow(0)} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} required />
          <Select label="Paid by" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABEL[m]}</option>)}
          </Select>
        </div>
        <Field label="Reference (optional)" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80} placeholder="UPI transaction id, cheque number…" />
        <div>
          <Field label="Days this buys" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ''))} required />
          <div className="mt-2 flex flex-wrap gap-2">
            {EXTEND_CHOICES.map((n) => (
              <button key={n} type="button" onClick={() => setDays(String(n))} className={`rounded-full border px-3 py-1 text-sm font-medium ${days === String(n) ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
                {n === 365 ? '1 year' : `${n} days`}
              </button>
            ))}
          </div>
        </div>
        {a.status === 'suspended' && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">This agency is suspended. A payment gives it days but does not switch it back on.</p>}
        {save.isError && <ErrorNote message={save.error.message} />}
        <Button type="submit" variant="success" disabled={save.isPending || !valid}>{save.isPending ? 'Saving…' : 'Save payment'}</Button>
      </form>

      {a.payments.length > 0 && (
        <div className="mt-6 border-t border-slate-200 pt-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Payments from this agency</h3>
            <a href={`/api/platform/payments-export?org_id=${a.id}`} className="text-sm text-brand-700 hover:underline">Download (CSV)</a>
          </div>
          <ul className="divide-y divide-slate-100">
            {a.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div>
                  <p className="font-medium text-slate-900">{rupees(p.amount_paise)} <span className="font-normal text-slate-500">· {PAYMENT_METHOD_LABEL[p.method]}{p.reference ? ` · ${p.reference}` : ''}</span></p>
                  <p className="text-xs text-slate-500">{planName(p.plan)} +{p.extend_days} days, until {fmtDate(p.plan_ends_at)}</p>
                </div>
                <span className="text-xs text-slate-500">{fmtDate(p.paid_on)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

type Setting = { mode: 'default' | 'custom' | 'unlimited'; n: string };
const toSetting = (o: LimitOverride): Setting => (o === null ? { mode: 'default', n: '' } : o === 'unlimited' ? { mode: 'unlimited', n: '' } : { mode: 'custom', n: String(o) });
const fromSetting = (s: Setting): LimitOverride | undefined => (s.mode === 'default' ? null : s.mode === 'unlimited' ? 'unlimited' : /^\d+$/.test(s.n) && Number(s.n) >= 1 && Number(s.n) <= 100000 ? Number(s.n) : undefined);
const show = (v: number | null) => (v === null ? 'unlimited' : String(v));

function LimitsCard({ a, onDone }: { a: AgencyDetailDto; onDone: (d: AgencyDetailDto) => void }) {
  const [its, setIts] = useState(toSetting(a.limits.overrides.itineraries_per_month));
  const [mem, setMem] = useState(toSetting(a.limits.overrides.members));
  useEffect(() => {
    setIts(toSetting(a.limits.overrides.itineraries_per_month));
    setMem(toSetting(a.limits.overrides.members));
  }, [a.limits]);

  const itsV = fromSetting(its);
  const memV = fromSetting(mem);
  const changed = itsV !== a.limits.overrides.itineraries_per_month || memV !== a.limits.overrides.members;
  const save = useMutation({
    mutationFn: () => api<AgencyDetailDto>(`/platform/agencies/${a.id}/limits`, { method: 'PUT', body: { itineraries_per_month: itsV, members: memV } }),
    onSuccess: onDone,
  });

  const row = (label: string, s: Setting, set: (s: Setting) => void, planDefault: number | null, now: number | null) => (
    <div className="rounded-lg border border-slate-200 p-3">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-medium text-slate-900">{label}</span>
        <span className="text-slate-500">Now {show(now)} · plan gives {show(planDefault)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select value={s.mode} onChange={(e) => set({ ...s, mode: e.target.value as Setting['mode'] })} aria-label={label} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
          <option value="default">Follow the plan</option>
          <option value="custom">A set number</option>
          <option value="unlimited">Unlimited</option>
        </select>
        {s.mode === 'custom' && (
          <input value={s.n} inputMode="numeric" onChange={(e) => set({ ...s, n: e.target.value.replace(/\D/g, '') })} aria-label={`${label} number`} className="min-h-10 w-28 rounded-lg border border-slate-300 px-3 text-sm" placeholder="e.g. 250" />
        )}
      </div>
    </div>
  );

  return (
    <Card>
      <h2 className="mb-4 border-b border-slate-200 pb-3 font-semibold text-slate-900">Limits for this agency</h2>
      <p className="mb-4 text-sm text-slate-600">Override the plan for a special deal or a trial extension. Follow the plan to remove the override.</p>
      <div className="space-y-3">
        {row('Itineraries a month', its, setIts, a.limits.plan_default.itineraries_per_month, a.limits.effective.itineraries_per_month)}
        {row('People', mem, setMem, a.limits.plan_default.members, a.limits.effective.members)}
      </div>
      {save.isError && <div className="mt-3"><ErrorNote message={save.error.message} /></div>}
      <div className="mt-4">
        <Button disabled={save.isPending || !changed || itsV === undefined || memV === undefined} onClick={() => save.mutate()}>
          {save.isPending ? 'Saving…' : 'Save limits'}
        </Button>
      </div>
    </Card>
  );
}

function TeamCard({ a, onDone }: { a: AgencyDetailDto; onDone: (d: AgencyDetailDto) => void }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const toggle = useMutation({
    mutationFn: (v: { userId: string; to: 'disable' | 'enable' }) =>
      api<AgencyDetailDto>(`/platform/agencies/${a.id}/members/${v.userId}/${v.to}`, { method: 'POST' }),
    onSuccess: onDone,
  });
  const owner = useMutation({
    mutationFn: (body: { user_id: string } | { phone: string }) => api<AgencyDetailDto>(`/platform/agencies/${a.id}/owner`, { method: 'POST', body }),
    onSuccess: (d) => {
      setConfirm(null);
      setPhone('');
      onDone(d);
    },
  });
  return (
    <Card>
      <h2 className="mb-4 border-b border-slate-200 pb-3 font-semibold text-slate-900">People ({a.member_list.length})</h2>
      {a.member_list.length === 0 ? (
        <p className="text-sm text-slate-500">Nobody has joined this agency yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {a.member_list.map((m) => (
            <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div>
                <p className="font-medium text-slate-900">{m.name ?? 'No name yet'}</p>
                <p className="text-xs text-slate-500">{m.phone ?? '—'} · last sign-in {lastSeen(m.last_login_at).toLowerCase()}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-slate-600">{ROLE_LABEL[m.role] ?? m.role}</span>
                {m.status === 'active' && m.role !== 'owner' && (
                  confirm === m.user_id ? (
                    <span className="flex items-center gap-2">
                      <Button disabled={owner.isPending} onClick={() => owner.mutate({ user_id: m.user_id })}>{owner.isPending ? 'Saving…' : 'Yes, make owner'}</Button>
                      <button type="button" className="text-sm text-slate-600 hover:underline" onClick={() => setConfirm(null)}>Cancel</button>
                    </span>
                  ) : (
                    <button type="button" className="text-sm font-medium text-brand-700 hover:underline" onClick={() => { setConfirm(m.user_id); owner.reset(); }}>Make owner</button>
                  )
                )}
                <Badge tone={MEMBER_STATUS_TONE[m.status]}>{m.status === 'disabled' ? 'Switched off' : m.status === 'invited' ? 'Invited' : 'Active'}</Badge>
                {m.status !== 'invited' && (
                  <Button
                    variant={m.status === 'disabled' ? 'success' : 'danger'}
                    disabled={toggle.isPending}
                    onClick={() => toggle.mutate({ userId: m.user_id, to: m.status === 'disabled' ? 'enable' : 'disable' })}
                  >
                    {m.status === 'disabled' ? 'Switch on' : 'Switch off'}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {toggle.isError && <div className="mt-3"><ErrorNote message={toggle.error.message} /></div>}
      {owner.isError && <div className="mt-3"><ErrorNote message={owner.error.message} /></div>}

      <form
        className="mt-5 flex flex-wrap items-end gap-3 border-t border-slate-200 pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          owner.mutate({ phone: phone.trim() });
        }}
      >
        <div className="min-w-56 flex-1">
          <Field label="Hand the agency to a mobile number" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="98765 43210" hint="They join as the owner. The current owner becomes an admin and keeps their login." />
        </div>
        <Button type="submit" disabled={owner.isPending || phone.trim().length < 10}>{owner.isPending ? 'Saving…' : 'Make owner'}</Button>
      </form>
    </Card>
  );
}

function NoteCard({ a, onDone }: { a: AgencyDetailDto; onDone: (d: AgencyDetailDto) => void }) {
  const [text, setText] = useState(a.admin_note ?? '');
  useEffect(() => setText(a.admin_note ?? ''), [a.admin_note]);
  const save = useMutation({
    mutationFn: () => api<AgencyDetailDto>(`/platform/agencies/${a.id}/note`, { method: 'PUT', body: { note: text.trim() } }),
    onSuccess: onDone,
  });
  return (
    <Card>
      <h2 className="mb-4 border-b border-slate-200 pb-3 font-semibold text-slate-900">Private note</h2>
      <p className="mb-3 text-sm text-slate-600">Only platform admins can see this. The agency never does.</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={1000}
        rows={4}
        aria-label="Private note"
        placeholder="e.g. Owner will pay on the 5th. Do not suspend."
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
      />
      {save.isError && <ErrorNote message={save.error.message} />}
      <div className="mt-3">
        <Button disabled={save.isPending || text.trim() === (a.admin_note ?? '')} onClick={() => save.mutate()}>
          {save.isPending ? 'Saving…' : 'Save note'}
        </Button>
      </div>
    </Card>
  );
}

function RenameCard({ a, onDone }: { a: AgencyDetailDto; onDone: (d: AgencyDetailDto) => void }) {
  const [name, setName] = useState(a.name);
  useEffect(() => setName(a.name), [a.name]);
  const save = useMutation({
    mutationFn: () => api<AgencyDetailDto>(`/platform/agencies/${a.id}/name`, { method: 'PUT', body: { name: name.trim() } }),
    onSuccess: onDone,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  return (
    <Card>
      <h2 className="mb-4 border-b border-slate-200 pb-3 font-semibold text-slate-900">Agency name</h2>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required hint="Numbers already issued keep their prefix, so old leads and bookings still make sense." />
        {save.isError && <ErrorNote message={save.error.message} />}
        <Button type="submit" disabled={save.isPending || name.trim().length < 2 || name.trim() === a.name}>
          {save.isPending ? 'Saving…' : 'Rename'}
        </Button>
      </form>
    </Card>
  );
}
