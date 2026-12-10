'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import type { VerifyOtpResponse } from '@toursaas/contracts';
import { PhoneField, phoneComplete } from '@/components/PhoneField';
import { Button, Card, ErrorNote, Field } from '@/components/ui';
import { api } from '@/lib/api';

type Step =
  | { name: 'phone' }
  | { name: 'code' }
  | { name: 'signup'; ticket: string }
  | { name: 'choose'; ticket: string; orgs: { id: string; name: string }[] };

const RESEND_SECONDS = 60;

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: 'phone' });
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [agency, setAgency] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function run(fn: () => Promise<void>) {
    setError('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  const sendCode = (e?: FormEvent) => {
    e?.preventDefault();
    return run(async () => {
      await api('/auth/otp/request', { body: { phone } });
      setCode('');
      setWait(RESEND_SECONDS);
      setStep({ name: 'code' });
    });
  };

  const verify = (e: FormEvent) => {
    e.preventDefault();
    return run(async () => {
      const r = await api<VerifyOtpResponse>('/auth/otp/verify', { body: { phone, code } });
      if (r.status === 'signed_in') router.replace('/dashboard');
      else if (r.status === 'needs_signup') setStep({ name: 'signup', ticket: r.ticket });
      else setStep({ name: 'choose', ticket: r.ticket, orgs: r.orgs });
    });
  };

  const register = (e: FormEvent) => {
    e.preventDefault();
    if (step.name !== 'signup') return;
    return run(async () => {
      await api('/auth/register', { body: { ticket: step.ticket, agency_name: agency } });
      router.replace('/dashboard');
    });
  };

  const choose = (orgId: string) => {
    if (step.name !== 'choose') return;
    return run(async () => {
      await api('/auth/select-org', { body: { ticket: step.ticket, org_id: orgId } });
      router.replace('/dashboard');
    });
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-brand-50 to-white p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-brand-700">Reboot Tour</h1>
          <p className="mt-1 text-sm text-slate-600">Itineraries and CRM for travel agencies</p>
        </div>
        <Card className="space-y-4">
          {error && <ErrorNote message={error} />}

          {step.name === 'phone' && (
            <form onSubmit={sendCode} className="space-y-4">
              <PhoneField
                label="Mobile number"
                value={phone}
                onChange={setPhone}
                hint="We send a 6-digit code on WhatsApp. No password needed."
                autoFocus
                required
              />
              <Button type="submit" className="w-full" disabled={busy || !phoneComplete(phone)}>
                {busy ? 'Sending…' : 'Get code'}
              </Button>
            </form>
          )}

          {step.name === 'code' && (
            <form onSubmit={verify} className="space-y-4">
              <Field
                label={`Code sent to ${phone}`}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                hint="Demo mode: the code is printed in the API server terminal."
                autoFocus
                required
              />
              <Button type="submit" className="w-full" disabled={busy || code.length !== 6}>
                {busy ? 'Checking…' : 'Continue'}
              </Button>
              <div className="flex justify-between text-sm">
                <button type="button" className="text-slate-600 underline" onClick={() => setStep({ name: 'phone' })}>
                  Change number
                </button>
                <button
                  type="button"
                  className="text-brand-700 underline disabled:text-slate-400 disabled:no-underline"
                  disabled={wait > 0 || busy}
                  onClick={() => sendCode()}
                >
                  {wait > 0 ? `Resend in ${wait}s` : 'Resend code'}
                </button>
              </div>
            </form>
          )}

          {step.name === 'signup' && (
            <form onSubmit={register} className="space-y-4">
              <p className="text-sm text-slate-600">New here. What is your agency called?</p>
              <Field
                label="Agency name"
                placeholder="Himalaya Escapes"
                value={agency}
                onChange={(e) => setAgency(e.target.value)}
                autoFocus
                required
                minLength={2}
              />
              <Button type="submit" className="w-full" disabled={busy || agency.trim().length < 2}>
                {busy ? 'Creating…' : 'Start free'}
              </Button>
            </form>
          )}

          {step.name === 'choose' && (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">Which agency do you want to open?</p>
              {step.orgs.map((o) => (
                <Button key={o.id} variant="secondary" className="w-full justify-start" disabled={busy} onClick={() => choose(o.id)}>
                  {o.name}
                </Button>
              ))}
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}
