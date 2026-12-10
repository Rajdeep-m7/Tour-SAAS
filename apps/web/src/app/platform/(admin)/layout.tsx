'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui';
import { api } from '@/lib/api';
import { usePlatformMe } from '@/lib/platform';

const LINKS = [
  { href: '/platform', label: 'Overview', icon: 'M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10' },
  { href: '/platform/agencies', label: 'Agencies', icon: 'M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6M9 10h.01M15 10h.01' },
  { href: '/platform/revenue', label: 'Revenue', icon: 'M3 17l6-6 4 4 8-8M15 7h6v6' },
  { href: '/platform/audit', label: 'Audit log', icon: 'M9 5h10M9 12h10M9 19h10M4 5h.01M4 12h.01M4 19h.01' },
];

/** The platform admin frame. Same shell as the agency app, so both feel like one product. */
export default function PlatformLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const me = usePlatformMe();
  const [menu, setMenu] = useState(false);
  // Desktop sidebar is a narrow icon bar that opens on hover and closes when the mouse leaves.
  const [hover, setHover] = useState(false);

  useEffect(() => {
    if (me.unauthenticated) router.replace('/platform/login');
  }, [me.unauthenticated, router]);
  useEffect(() => setMenu(false), [pathname]);

  if (me.isLoading || me.unauthenticated) {
    return <div className="flex min-h-screen items-center justify-center text-slate-500">Loading…</div>;
  }
  if (me.isError || !me.data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-slate-700">We could not reach the server.</p>
        <Button onClick={() => me.refetch()}>Try again</Button>
      </div>
    );
  }

  const isActive = (href: string) => (href === '/platform' ? pathname === '/platform' : pathname === href || pathname.startsWith(`${href}/`));

  async function logout() {
    await api('/platform/auth/logout', { method: 'POST' }).catch(() => undefined);
    qc.clear();
    router.replace('/platform/login');
  }

  const row = (active: boolean) =>
    `relative flex items-center gap-3 rounded-lg px-3 py-3 text-base font-medium transition-colors ${active ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`;

  return (
    <div className="min-h-screen lg:flex">
      {/* Desktop sidebar: a narrow icon bar that floats open on hover */}
      <div className="relative hidden w-[4.5rem] lg:block">
        <aside
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          className={`fixed inset-y-0 left-0 z-30 flex flex-col border-r border-slate-200 bg-white py-4 transition-[width,box-shadow] duration-200 ${hover ? 'w-60 shadow-xl shadow-slate-300/40' : 'w-[4.5rem]'}`}
        >
          <div className="flex h-12 items-center gap-3 overflow-hidden px-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-700 text-sm font-extrabold text-white">RT</span>
            {hover && (
              <span className="min-w-0 leading-tight">
                <span className="block text-lg font-bold text-slate-900">Reboot Tour</span>
                <span className="block truncate text-xs text-slate-500">Platform admin</span>
              </span>
            )}
          </div>
          <nav className="mt-4 flex-1 space-y-1 overflow-x-hidden px-3">
            {LINKS.map((l) => {
              const on = isActive(l.href);
              return (
                <Link key={l.href} href={l.href} title={l.label} className={row(on)}>
                  {on && <span className="absolute inset-y-2 left-0 w-[0.1875rem] rounded-r bg-brand-600" />}
                  <Icon d={l.icon} />
                  {hover && <span className="whitespace-nowrap">{l.label}</span>}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-3 overflow-hidden border-t border-slate-100 px-4 pt-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">PA</span>
            {hover && (
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-medium text-slate-900">{me.data.phone}</span>
                <span className="block text-xs text-slate-500">Platform admin</span>
              </span>
            )}
          </div>
        </aside>
      </div>

      <div className="min-w-0 flex-1 pb-16 lg:pb-0">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:h-16 sm:px-6">
          <p className="font-extrabold text-brand-700 lg:hidden">Reboot Tour</p>
          <span className="flex-1" />
          <span className="hidden rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 sm:inline">Platform admin</span>
          <div className="relative">
            <button
              aria-label="Account"
              onClick={() => setMenu((o) => !o)}
              className="grid h-9 w-9 place-items-center rounded-full bg-brand-100 text-sm font-extrabold text-brand-800"
            >
              PA
            </button>
            {menu && (
              <div className="absolute right-0 top-11 z-20 w-56 rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-lg">
                <p className="truncate font-semibold text-slate-900">{me.data.phone}</p>
                <p className="truncate text-xs text-slate-500">Platform admin</p>
                <button onClick={logout} className="mt-3 w-full rounded-lg border border-slate-300 py-2 font-medium text-slate-800 hover:bg-slate-50">
                  Sign out
                </button>
              </div>
            )}
          </div>
        </header>
        <main className="w-full p-4 sm:p-6">{children}</main>
      </div>

      {/* Phone bottom bar */}
      <nav className="fixed inset-x-0 bottom-0 z-20 flex gap-1 overflow-x-auto border-t border-slate-200 bg-white p-1.5 lg:hidden">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className={`shrink-0 rounded-lg px-3 py-2.5 text-xs font-semibold ${isActive(l.href) ? 'bg-brand-50 text-brand-800' : 'text-slate-600'}`}>
            {l.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}
