'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { PhoneField, phoneComplete } from '@/components/PhoneField';
import { Button, Card, ErrorNote, Field } from '@/components/ui';
import { api } from '@/lib/api';

/** Sign in for the people who run the product. A different door from the agency login. */
export default function PlatformLoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api('/platform/auth/login', { body: { phone, password } });
      router.replace('/platform');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Platform admin</h1>
          <p className="mt-1 text-sm text-slate-600">Reboot Tour. For the team that runs the product.</p>
        </div>
        <Card>
          <form onSubmit={submit} className="space-y-4">
            {error && <ErrorNote message={error} />}
            <PhoneField label="Mobile number" value={phone} onChange={setPhone} autoFocus required />
            <Field
              label="Password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <Button type="submit" className="w-full" disabled={busy || !phoneComplete(phone) || !password}>
              {busy ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
        </Card>
        <p className="mt-4 text-center text-sm text-slate-500">
          Looking for your agency? <a href="/login" className="text-brand-700 underline">Agency sign in</a>
        </p>
      </div>
    </main>
  );
}
