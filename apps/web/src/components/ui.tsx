'use client';

import { useEffect } from 'react';
import { DatePicker } from './DatePicker';
import type {
  ButtonHTMLAttributes,
  ChangeEvent,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

const cx = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' ');

export function Button({
  variant = 'primary',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'success' | 'ghost' }) {
  const styles = {
    primary: 'bg-brand-700 text-white hover:bg-brand-800',
    secondary: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50',
    // Green is for WhatsApp and for approving; red is for rejecting, cancelling and deleting.
    success: 'bg-green-600 text-white hover:bg-green-700',
    danger: 'bg-red-700 text-white hover:bg-red-800',
    ghost: 'text-slate-700 hover:bg-slate-100',
  }[variant];
  return (
    <button
      {...props}
      className={cx(
        'inline-flex min-h-10 items-center justify-center rounded-lg px-4 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
        styles,
        className,
      )}
    />
  );
}

export function Field({
  label,
  hint,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  if (props.type === 'date') {
    // Date fields use the app's own calendar instead of the browser's.
    const { value, onChange, min, max, required, disabled } = props;
    return (
      <div className="relative block">
        <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
        <DatePicker
          value={typeof value === 'string' ? value : ''}
          onChange={(v) => onChange?.({ target: { value: v } } as ChangeEvent<HTMLInputElement>)}
          min={typeof min === 'string' ? min : undefined}
          max={typeof max === 'string' ? max : undefined}
          required={required}
          disabled={disabled}
          invalid={!!error}
          aria-label={label}
        />
        {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
        {error && <span className="mt-1 block text-xs text-red-700">{error}</span>}
      </div>
    );
  }
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      <input
        {...props}
        className={cx(
          'min-h-11 w-full rounded-lg border bg-white px-3 text-base outline-none focus:ring-2 focus:border-brand-500 focus:ring-2 focus:ring-brand-200',
          error ? 'border-red-500' : 'border-slate-300',
        )}
      />
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-700">{error}</span>}
    </label>
  );
}

export function Select({
  label,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <label className="block">
      {label && <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>}
      <select
        {...props}
        className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200 disabled:bg-slate-50"
      >
        {children}
      </select>
    </label>
  );
}

/** Numbers to show: first, last, and a window around the current page, with gaps as null. */
const pageWindow = (page: number, pages: number): (number | null)[] => {
  const keep = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...keep].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1]! > 1) out.push(null);
    out.push(n);
  });
  return out;
};

export function Pager({
  page,
  limit,
  total,
  onPage,
}: {
  page: number;
  limit: number;
  total: number;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / limit));
  // The list shrank under us (rows deleted or filtered away): step back to the last page that exists.
  useEffect(() => {
    if (page > pages) onPage(pages);
  }, [page, pages, onPage]);
  if (total <= limit) return null;
  const go = (p: number) => {
    onPage(p);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const btn = 'inline-flex h-9 min-w-9 items-center justify-center rounded-lg border px-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <nav aria-label="Pagination" className="mt-4 flex flex-col items-center justify-between gap-3 text-sm text-slate-600 sm:flex-row">
      <span>
        Showing {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}
      </span>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button type="button" className={`${btn} border-slate-300 bg-white hover:bg-slate-50`} disabled={page <= 1} onClick={() => go(page - 1)}>
          ‹ Prev
        </button>
        {pageWindow(page, pages).map((n, i) =>
          n === null ? (
            <span key={`gap${i}`} className="px-1 text-slate-400">…</span>
          ) : (
            <button
              key={n}
              type="button"
              aria-current={n === page ? 'page' : undefined}
              className={`${btn} ${n === page ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white hover:bg-slate-50'}`}
              onClick={() => go(n)}
            >
              {n}
            </button>
          ),
        )}
        <button type="button" className={`${btn} border-slate-300 bg-white hover:bg-slate-50`} disabled={page >= pages} onClick={() => go(page + 1)}>
          Next ›
        </button>
      </div>
    </nav>
  );
}

export function TextArea({
  label,
  hint,
  error,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string; error?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      <textarea
        rows={4}
        {...props}
        className={cx(
          'w-full rounded-lg border bg-white px-3 py-2 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200',
          error ? 'border-red-500' : 'border-slate-300',
        )}
      />
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-700">{error}</span>}
    </label>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-xl border border-slate-200 bg-white p-5 shadow-sm', className)}>{children}</div>;
}

export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
      {action}
    </div>
  );
}

/**
 * A small status label whose colour means something, the same everywhere:
 * green = approved / paid / done, amber = waiting or needs a change, red = rejected / cancelled / overdue,
 * blue = in progress, grey = not started.
 */
export function Badge({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'green' | 'amber' | 'red' | 'blue' }) {
  const look = {
    slate: { pill: 'border-slate-200 bg-slate-50 text-slate-700', dot: 'bg-slate-400' },
    green: { pill: 'border-green-200 bg-green-50 text-green-800', dot: 'bg-green-600' },
    amber: { pill: 'border-amber-200 bg-amber-50 text-amber-800', dot: 'bg-amber-500' },
    red: { pill: 'border-red-200 bg-red-50 text-red-800', dot: 'bg-red-600' },
    blue: { pill: 'border-brand-200 bg-brand-50 text-brand-800', dot: 'bg-brand-600' },
  }[tone];
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium', look.pill)}>
      <span className={cx('h-1.5 w-1.5 rounded-full', look.dot)} aria-hidden />
      {children}
    </span>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
      <p className="font-medium text-slate-800">{title}</p>
      {hint && <p className="mt-1 text-sm text-slate-500">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
      {message}
    </p>
  );
}

/** The one table style used by every list: light header, thin row lines, hover highlight. */
export function DataTable({ headers, children, minWidth = 640 }: { headers: string[]; children: ReactNode; minWidth?: number }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-left text-sm" style={{ minWidth: `${minWidth / 16}rem` }}>
        <thead className="border-b border-slate-200 bg-slate-50 text-sm font-semibold text-slate-800">
          <tr>
            {headers.map((h, i) => (
              <th key={`${h}-${i}`} className="whitespace-nowrap px-4 py-2.5">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-slate-700">{children}</tbody>
      </table>
    </div>
  );
}

/** A table row that can be clicked to open the record. */
export function Tr({ onClick, children }: { onClick?: () => void; children: ReactNode }) {
  return (
    <tr onClick={onClick} className={onClick ? 'cursor-pointer hover:bg-slate-50' : undefined}>
      {children}
    </tr>
  );
}
export const Td = ({ children, className = '' }: { children?: ReactNode; className?: string }) => (
  <td className={`px-4 py-3 align-middle ${/(^| )text-/.test(className) ? '' : 'text-slate-700'} ${className}`}>{children}</td>
);
