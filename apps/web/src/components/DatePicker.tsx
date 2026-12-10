'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/** Dates travel as YYYY-MM-DD text, never as Date objects, so time zones cannot shift them. */
const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parse = (s: string): { y: number; m: number; d: number } | null => {
  const hit = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return hit ? { y: Number(hit[1]), m: Number(hit[2]) - 1, d: Number(hit[3]) } : null;
};
const todayIso = () => new Date().toLocaleDateString('en-CA');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

const show = (s: string) => {
  const p = parse(s);
  return p ? `${p.d} ${MONTHS[p.m]!.slice(0, 3)} ${p.y}` : '';
};

export interface DatePickerProps {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
  'aria-label'?: string;
  /** Classes for the button that opens the calendar. */
  className?: string;
}

const POPUP_W = 288;

/** Button style for the compact "from – to" pickers inside a filter box. */
export const RANGE_BTN =
  'flex min-h-9 items-center gap-2 rounded-md px-2 text-left text-sm outline-none hover:bg-slate-100 focus:ring-2 focus:ring-brand-200';

export function DatePicker({ value, onChange, min, max, placeholder = 'Select date', disabled, required, invalid, className, ...rest }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const start = parse(value) ?? parse(todayIso())!;
  const [view, setView] = useState({ y: start.y, m: start.m });
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  const openIt = () => {
    const p = parse(value) ?? parse(todayIso())!;
    setView({ y: p.y, m: p.m });
    setOpen(true);
  };

  // Sit under the button, or above it when there is no room below; stay inside the screen sideways.
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const place = () => {
      const r = btn.current!.getBoundingClientRect();
      const h = pop.current?.offsetHeight ?? 340;
      const below = window.innerHeight - r.bottom;
      const top = below >= h + 12 || r.top < h + 12 ? r.bottom + 6 : r.top - h - 6;
      const left = Math.max(8, Math.min(r.left, window.innerWidth - POPUP_W - 8));
      setPos({ left, top });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, view]);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!pop.current?.contains(t) && !btn.current?.contains(t)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key, true);
    };
  }, [open]);

  const shift = (by: number) => {
    const total = view.y * 12 + view.m + by;
    setView({ y: Math.floor(total / 12), m: ((total % 12) + 12) % 12 });
  };

  const first = new Date(view.y, view.m, 1).getDay(); // 0 = Sunday
  const lead = (first + 6) % 7; // blanks before the 1st, with Monday first
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const today = todayIso();
  const blocked = (iso: string) => (!!min && iso < min) || (!!max && iso > max);

  const pick = (iso: string) => {
    if (blocked(iso)) return;
    onChange(iso);
    setOpen(false);
    btn.current?.focus();
  };

  const popup =
    open &&
    createPortal(
      <div
        ref={pop}
        role="dialog"
        aria-label="Choose a date"
        // Keep clicks here from reaching a drawer behind, which would otherwise treat them as outside clicks.
        onMouseDown={(e) => e.stopPropagation()}
        style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999, width: POPUP_W }}
        className="fixed z-[200] rounded-xl border border-slate-200 bg-white p-3 shadow-xl"
      >
        <div className="mb-2 flex items-center justify-between">
          <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100">
            <Chevron dir="left" />
          </button>
          <p className="text-sm font-semibold text-slate-900">{MONTHS[view.m]} {view.y}</p>
          <button type="button" onClick={() => shift(1)} aria-label="Next month" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100">
            <Chevron dir="right" />
          </button>
        </div>
        <div className="grid grid-cols-7 text-center text-xs font-medium text-slate-500">
          {WEEKDAYS.map((w) => <span key={w} className="py-1.5">{w}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-y-0.5">
          {cells.map((d, i) => {
            if (d === null) return <span key={`b${i}`} />;
            const iso = toIso(view.y, view.m, d);
            const selected = iso === value;
            const off = blocked(iso);
            return (
              <button
                key={iso}
                type="button"
                disabled={off}
                onClick={() => pick(iso)}
                aria-label={show(iso)}
                aria-pressed={selected}
                className={[
                  'mx-auto flex h-9 w-9 items-center justify-center rounded-full text-sm transition',
                  selected ? 'bg-brand-700 font-semibold text-white' : 'text-slate-800 hover:bg-slate-100',
                  !selected && iso === today ? 'font-semibold text-brand-700 ring-1 ring-brand-300' : '',
                  off ? 'cursor-not-allowed text-slate-300 hover:bg-transparent' : '',
                ].join(' ')}
              >
                {d}
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
          <button type="button" disabled={blocked(today)} onClick={() => pick(today)} className="rounded-lg px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-50 disabled:text-slate-300 disabled:hover:bg-transparent">
            Today
          </button>
          {!required && value && (
            <button type="button" onClick={() => { onChange(''); setOpen(false); }} className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100">
              Clear
            </button>
          )}
        </div>
      </div>,
      document.body,
    );

  return (
    <>
      <button
        ref={btn}
        type="button"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openIt())}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={rest['aria-label']}
        className={
          className ??
          `flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 text-left text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200 disabled:opacity-50 ${invalid ? 'border-red-500' : 'border-slate-300'}`
        }
      >
        <span className={value ? 'text-slate-900' : 'text-slate-400'}>{value ? show(value) : placeholder}</span>
        <CalendarIcon />
      </button>
      {/* Lets a form with a required date still refuse to submit while it is empty. */}
      {required && <input tabIndex={-1} aria-hidden value={value} onChange={() => undefined} required className="pointer-events-none absolute h-0 w-0 opacity-0" />}
      {popup}
    </>
  );
}

function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={dir === 'left' ? 'M12 5l-5 5 5 5' : 'M8 5l5 5-5 5'} />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-slate-500" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  );
}
