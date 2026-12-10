/** Outline icons (24x24) for the five catalogue kinds. */
const PATHS: Record<string, string> = {
  // map pin
  destinations: 'M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z',
  // building with windows
  hotels: 'M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3M16.5 13h.01M16.5 17h.01',
  // car
  vehicles: 'M5 16V12l2-5h10l2 5v4M3 16h18v3H3zM7.5 19v1.5M16.5 19v1.5M7 13h.01M17 13h.01',
  // route with two stops
  routes: 'M6 19a2 2 0 100-4 2 2 0 000 4zM18 9a2 2 0 100-4 2 2 0 000 4zM8 17h7a3 3 0 000-6H9a3 3 0 010-6h7',
  // compass / sparkle for things to do
  activities: 'M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2L12 3z',
};

export function KindIcon({ kind, className = 'h-4 w-4' }: { kind: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`${className} shrink-0`} aria-hidden>
      <path d={PATHS[kind] ?? 'M12 12h.01'} />
    </svg>
  );
}
