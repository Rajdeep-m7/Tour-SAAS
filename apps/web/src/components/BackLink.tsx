import Link from 'next/link';
import type { ReactNode } from 'react';

/** The "go back" button at the top of a detail page: an arrow in a small bordered button. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="mb-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white py-1.5 pl-2.5 pr-3.5 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 print:hidden"
    >
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 5l-5 5 5 5" />
      </svg>
      {children}
    </Link>
  );
}
