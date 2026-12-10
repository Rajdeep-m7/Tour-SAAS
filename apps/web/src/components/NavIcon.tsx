/** Simple outline icons (24x24, stroke) for the sidebar, keyed by route. */
const PATHS: Record<string, string> = {
  '/dashboard': 'M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  '/leads': 'M4 5h16l-6 8v6l-4-2v-4L4 5z',
  '/customers': 'M16 11a4 4 0 10-8 0 4 4 0 008 0zM4 21c0-4 3.6-6 8-6s8 2 8 6',
  '/itineraries': 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6',
  '/bookings': 'M4 7a2 2 0 012-2h12a2 2 0 012 2v3a2 2 0 000 4v3a2 2 0 01-2 2H6a2 2 0 01-2-2v-3a2 2 0 000-4V7zM14 5v14',
  '/catalogue': 'M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z',
  '/team': 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3.3 2.7-5 6-5s6 1.7 6 5M17 11a2.5 2.5 0 100-5M21 19c0-2.4-1.4-3.8-3.5-4.5',
  '/settings': 'M4 21V8l8-5 8 5v13H4zM9 21v-6h6v6',
  '/plan': 'M3 7h18v12H3zM3 11h18M7 15h3',
};

export function NavIcon({ href, className = 'h-5 w-5' }: { href: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`${className} shrink-0`} aria-hidden>
      <path d={PATHS[href] ?? 'M12 12h.01'} />
    </svg>
  );
}
