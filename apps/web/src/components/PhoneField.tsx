'use client';

import { useEffect, useState } from 'react';

/** Country dial codes and how many digits a mobile number has after the code. India first. */
export const COUNTRIES = [
  { iso: 'IN', name: 'India', dial: '91', len: 10 },
  { iso: 'NP', name: 'Nepal', dial: '977', len: 10 },
  { iso: 'BT', name: 'Bhutan', dial: '975', len: 8 },
  { iso: 'BD', name: 'Bangladesh', dial: '880', len: 10 },
  { iso: 'LK', name: 'Sri Lanka', dial: '94', len: 9 },
  { iso: 'MV', name: 'Maldives', dial: '960', len: 7 },
  { iso: 'AE', name: 'UAE', dial: '971', len: 9 },
  { iso: 'SG', name: 'Singapore', dial: '65', len: 8 },
  { iso: 'TH', name: 'Thailand', dial: '66', len: 9 },
  { iso: 'MY', name: 'Malaysia', dial: '60', len: 9 },
  { iso: 'GB', name: 'United Kingdom', dial: '44', len: 10 },
  { iso: 'US', name: 'USA / Canada', dial: '1', len: 10 },
  { iso: 'AU', name: 'Australia', dial: '61', len: 9 },
] as const;
type Country = (typeof COUNTRIES)[number];
const INDIA = COUNTRIES[0];

/** Splits "+919876543210" into its country and the digits after it. A bare number is taken as Indian. */
function split(value: string): { country: Country; national: string } {
  const v = value.replace(/[\s\-()]/g, '');
  if (!v.startsWith('+')) return { country: INDIA, national: v.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '') };
  const digits = v.slice(1).replace(/\D/g, '');
  const hit = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length).find((c) => digits.startsWith(c.dial));
  return hit ? { country: hit, national: digits.slice(hit.dial.length) } : { country: INDIA, national: digits };
}

/** Digits only; drops a pasted country code or leading 0, and caps at the country's length. */
const tidy = (raw: string, c: Country): string => {
  let d = raw.replace(/\D/g, '');
  if (d.length > c.len && d.startsWith(c.dial)) d = d.slice(c.dial.length);
  if (d.length > c.len && d.startsWith('0')) d = d.slice(1);
  return d.slice(0, c.len);
};

/** True when the value is a full number for its country (10 digits for India). Empty is not complete. */
export function phoneComplete(value: string): boolean {
  const { country, national } = split(value);
  return national.length === country.len && (country.iso !== 'IN' || /^[6-9]/.test(national));
}

/**
 * Country code picker plus a digits-only box. The value it reports is the whole number, e.g.
 * "+919876543210", or "" when nothing is typed, so forms can send it as it is.
 */
export function PhoneField({
  label,
  value,
  onChange,
  onBlur,
  required,
  disabled,
  autoFocus,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  required?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  hint?: string;
}) {
  const parsed = split(value);
  // With an empty box there is no number to read the country from, so remember the choice.
  const [picked, setPicked] = useState<Country>(parsed.country);
  useEffect(() => {
    if (parsed.national) setPicked(parsed.country);
  }, [parsed.national, parsed.country]);
  const country = parsed.national ? parsed.country : picked;
  const national = parsed.national;

  const emit = (c: Country, digits: string) => onChange(digits ? `+${c.dial}${digits}` : '');
  const incomplete = national.length > 0 && !phoneComplete(value);
  const indiaStart = country.iso === 'IN' && national.length > 0 && !/^[6-9]/.test(national);
  const error = indiaStart ? 'Indian mobile numbers start with 6, 7, 8 or 9' : incomplete && national.length >= country.len ? 'Enter a valid number' : '';

  return (
    <div className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      <div className={`flex min-h-11 overflow-hidden rounded-lg border bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-200 ${error ? 'border-red-500' : 'border-slate-300'} ${disabled ? 'opacity-60' : ''}`}>
        <select
          aria-label="Country code"
          value={country.iso}
          disabled={disabled}
          onChange={(e) => {
            const c = COUNTRIES.find((x) => x.iso === e.target.value) ?? INDIA;
            setPicked(c);
            emit(c, national.slice(0, c.len));
          }}
          className="shrink-0 border-r border-slate-200 bg-slate-50 px-2 text-sm outline-none"
        >
          {COUNTRIES.map((c) => (
            <option key={c.iso} value={c.iso}>{c.iso} +{c.dial}</option>
          ))}
        </select>
        <input
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          value={national}
          disabled={disabled}
          autoFocus={autoFocus}
          required={required}
          placeholder={'9'.repeat(country.len).replace(/(\d{5})(\d+)/, '$1 $2')}
          onChange={(e) => emit(country, tidy(e.target.value, country))}
          onBlur={onBlur}
          pattern={`\\d{${country.len}}`}
          title={`Enter ${country.len} digits`}
          className="min-w-0 flex-1 px-3 text-base outline-none"
        />
      </div>
      {error ? <span className="mt-1 block text-xs text-red-700">{error}</span> : hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : <span className="mt-1 block text-xs text-slate-500">{country.len} digits, without the country code</span>}
    </div>
  );
}
