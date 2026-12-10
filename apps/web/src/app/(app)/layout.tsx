'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { NavIcon } from '@/components/NavIcon';
import { Button } from '@/components/ui';
import { api } from '@/lib/api';
import { NotificationBell } from '@/components/NotificationBell';
import { KindIcon } from '@/components/catalogue/KindIcon';
import { NAV_GROUPS, type NavItem } from '@/lib/nav';
import { useMe } from '@/lib/session';

const initials = (s: string) =>
  s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const me = useMe();
  const [menu, setMenu] = useState(false);
  // Desktop sidebar is a narrow icon bar that opens on hover and closes when the mouse leaves.
  const [hover, setHover] = useState(false);
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (me.unauthenticated) router.replace('/login');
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

  const { org, user, role } = me.data;
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => !n.module || me.allowed(n.module, 'read')) })).filter((g) => g.items.length);
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    qc.clear();
    router.replace('/login');
  }

  const row = (active: boolean) =>
    `relative flex items-center gap-3 rounded-lg px-3 py-3 text-base font-medium transition-colors ${active ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`;
  const bar = (active: boolean) => active && <span className="absolute inset-y-2 left-0 w-[0.1875rem] rounded-r bg-brand-600" />;

  const link = (n: { href: string; label: string }, wide: boolean) => {
    const on = isActive(n.href);
    return (
      <Link key={n.href} href={n.href} title={n.label} className={row(on)}>
        {bar(on)}
        <NavIcon href={n.href} className="h-6 w-6" />
        {wide && <span className="whitespace-nowrap">{n.label}</span>}
      </Link>
    );
  };

  const item = (n: NavItem, wide: boolean) => {
    if (!n.children || !wide) return link(n, wide);
    const on = isActive(n.href);
    const open = openMenus[n.href] ?? on;
    return (
      <div key={n.href}>
        <button onClick={() => setOpenMenus({ ...openMenus, [n.href]: !open })} aria-expanded={open} className={`${row(on)} w-full`}>
          {bar(on)}
          <NavIcon href={n.href} className="h-6 w-6" />
          <span className="flex-1 whitespace-nowrap text-left">{n.label}</span>
          <svg viewBox="0 0 20 20" className={`h-5 w-5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 8l5 5 5-5" /></svg>
        </button>
        {open && (
          <div className="my-1 ml-[1.375rem] space-y-0.5 border-l border-slate-200 pl-3">
            {n.children.map((c) => (
              <Link key={c.href} href={c.href} className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-[0.9375rem] ${isActive(c.href) ? 'font-semibold text-brand-700' : 'text-slate-500 hover:text-slate-900'}`}>
                <KindIcon kind={c.href.split('/').pop() ?? ''} className="h-5 w-5" />
                {c.label}
              </Link>
            ))}
          </div>
        )}
      </div>
    );
  };

  const items = groups.flatMap((g) => g.items);

  return (
    <div className="min-h-screen lg:flex">
      {/* Desktop sidebar: a narrow icon bar that floats open on hover */}
      <div className="relative hidden w-[4.5rem] lg:block print:!hidden">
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
                <span className="block truncate text-xs text-slate-500">{org.name}</span>
              </span>
            )}
          </div>
          <nav className="mt-4 flex-1 space-y-1 overflow-y-auto overflow-x-hidden px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {items.map((n) => item(n, hover))}
          </nav>
          <div className="flex items-center gap-3 overflow-hidden border-t border-slate-100 px-4 pt-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">{initials(user.name ?? user.phone)}</span>
            {hover && (
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-medium text-slate-900">{user.name ?? user.phone}</span>
                <span className="block text-xs capitalize text-slate-500">{role}</span>
              </span>
            )}
          </div>
        </aside>
      </div>

      <div className="min-w-0 flex-1 pb-16 lg:pb-0">
        <header className="sticky top-0 z-10 flex print:hidden h-14 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:h-16 sm:px-6">
          <p className="font-extrabold text-brand-700 lg:hidden">Reboot Tour</p>
          <span className="flex-1" />
          {me.allowed('leads', 'add') && (
            <Link href="/leads?add=1" className="rounded-lg bg-brand-700 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-800">
              ＋ Quick add
            </Link>
          )}
          <NotificationBell />
          <div className="relative">
            <button
              aria-label="Account"
              onClick={() => setMenu((o) => !o)}
              className="grid h-9 w-9 place-items-center rounded-full bg-brand-100 text-sm font-extrabold text-brand-800"
            >
              {initials(user.name ?? user.phone)}
            </button>
            {menu && (
              <div className="absolute right-0 top-11 z-20 w-56 rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-lg">
                <p className="truncate font-semibold text-slate-900">{user.name ?? user.phone}</p>
                <p className="truncate text-xs capitalize text-slate-500">{role} · {org.name}</p>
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
      <nav className="fixed inset-x-0 bottom-0 z-20 flex gap-1 print:hidden overflow-x-auto border-t border-slate-200 bg-white p-1.5 lg:hidden">
        {groups.flatMap((g) => g.items).flatMap((n) => (n.children ?? [n])).map((n) => (
          <Link key={n.href} href={n.href} className={`shrink-0 rounded-lg px-3 py-2.5 text-xs font-semibold ${isActive(n.href) ? 'bg-brand-50 text-brand-800' : 'text-slate-600'}`}>
            {n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
