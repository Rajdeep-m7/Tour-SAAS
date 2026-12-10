'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { NotificationDto, NotificationsResponse, NotificationTone } from '@toursaas/contracts';
import { api } from '@/lib/api';

const TONE: Record<NotificationTone, { dot: string; icon: string }> = {
  danger: { dot: 'bg-red-600', icon: 'bg-slate-100 text-red-600' },
  warn: { dot: 'bg-brand-600', icon: 'bg-slate-100 text-slate-600' },
  good: { dot: 'bg-brand-600', icon: 'bg-slate-100 text-slate-600' },
  info: { dot: 'bg-brand-600', icon: 'bg-slate-100 text-slate-600' },
};
const ICON: Record<NotificationDto['kind'], string> = {
  itinerary_approved: 'M5 13l4 4L19 7',
  itinerary_changes: 'M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4',
  payment_overdue: 'M12 8v5M12 17h.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
  payment_due: 'M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  followups_overdue: 'M5 4h14l-5 7v6l-4 2v-8L5 4z',
  followups_today: 'M5 4h14l-5 7v6l-4 2v-8L5 4z',
};

/** "2h ago", "3d ago"; for something that falls due later, "in 2d". */
const ago = (iso: string): string => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  const abs = Math.abs(mins);
  const unit = abs < 60 ? `${abs}m` : abs < 1440 ? `${Math.round(abs / 60)}h` : `${Math.round(abs / 1440)}d`;
  return abs < 1 ? 'now' : mins >= 0 ? `${unit} ago` : `in ${unit}`;
};

/** The bell in the top bar: a badge for what is new, and a list of what needs attention. */
export function NotificationBell() {
  const router = useRouter();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const q = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<NotificationsResponse>('/notifications'),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
  const read = useMutation({
    mutationFn: (body: { all: true } | { keys: string[] }) => api<NotificationsResponse>('/notifications/read', { body }),
    onSuccess: (d) => qc.setQueryData(['notifications'], d),
  });

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const items = q.data?.items ?? [];
  const unread = q.data?.unread ?? 0;
  const go = (n: NotificationDto) => {
    if (!n.read) read.mutate({ keys: [n.key] });
    setOpen(false);
    router.push(n.link);
  };

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="relative grid h-10 w-10 place-items-center rounded-full text-slate-600 hover:bg-slate-100"
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6zM10 19a2 2 0 004 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand-700 px-1 text-[0.6875rem] font-bold leading-none text-white">{unread > 9 ? '9+' : unread}</span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 z-40 max-h-[75vh] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[24rem]">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="font-semibold text-slate-900">Notifications {unread > 0 && <span className="text-sm font-normal text-slate-500">· {unread} new</span>}</p>
            {unread > 0 && (
              <button type="button" onClick={() => read.mutate({ all: true })} disabled={read.isPending} className="text-sm text-brand-700 hover:underline disabled:opacity-50">Mark all as read</button>
            )}
          </div>
          <div className="max-h-[calc(75vh-3.25rem)] overflow-y-auto">
            {q.isError && <p className="px-4 py-6 text-center text-sm text-red-700">Could not load notifications.</p>}
            {q.isLoading && <p className="px-4 py-6 text-center text-sm text-slate-500">Loading…</p>}
            {q.data && items.length === 0 && (
              <div className="px-4 py-10 text-center">
                <p className="font-medium text-slate-800">You are all caught up</p>
                <p className="mt-1 text-sm text-slate-500">Approvals, change requests, due payments and follow-ups show up here.</p>
              </div>
            )}
            <ul className="divide-y divide-slate-100">
              {items.map((n) => (
                <li key={n.key}>
                  <button type="button" onClick={() => go(n)} className={`flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 ${n.read ? '' : 'bg-slate-50'}`}>
                    <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full ${TONE[n.tone].icon}`}>
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICON[n.kind]} /></svg>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${n.read ? 'font-medium text-slate-700' : 'font-semibold text-slate-900'}`}>{n.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-sm text-slate-600">{n.body}</span>
                      <span className="mt-1 block text-xs text-slate-400">{ago(n.at)}</span>
                    </span>
                    {!n.read && <span className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${TONE[n.tone].dot}`} aria-label="New" />}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
