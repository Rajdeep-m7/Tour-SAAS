'use client';

import { fromLocalInput, toLocalInput } from '@/lib/format';

const at = (daysAhead: number, hour: number) => {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

const CHIPS: { label: string; make: () => string }[] = [
  { label: 'In 2 hours', make: () => new Date(Date.now() + 2 * 3_600_000).toISOString() },
  { label: 'Tomorrow 10 am', make: () => at(1, 10) },
  { label: 'In 3 days', make: () => at(3, 10) },
  { label: 'Next week', make: () => at(7, 10) },
];

/** A follow-up date and time with one-tap shortcuts. `value` is an ISO instant or null. */
export function FollowUpPicker({
  value,
  onChange,
  disabled,
}: {
  value: string | null;
  onChange: (iso: string | null) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-slate-700">Follow up on</span>
      <input
        type="datetime-local"
        value={toLocalInput(value)}
        disabled={disabled}
        onChange={(e) => onChange(fromLocalInput(e.target.value))}
        className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
      />
      {!disabled && (
        <div className="mt-2 flex flex-wrap gap-2">
          {CHIPS.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={() => onChange(c.make())}
              className="rounded-full border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-brand-50"
            >
              {c.label}
            </button>
          ))}
          {value && (
            <button type="button" onClick={() => onChange(null)} className="rounded-full px-3 py-1 text-xs font-medium text-slate-500 underline">
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}
