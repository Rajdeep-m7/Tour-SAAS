'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { ProposalDto } from '@toursaas/contracts';
import { Button, ErrorNote, TextArea } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate, rupees } from '@/lib/format';

/** The customer's approve / ask-for-changes box at the end of the shared proposal. */
export function ProposalResponsePanel({ p, token }: { p: ProposalDto; token: string }) {
  const qc = useQueryClient();
  const [choice, setChoice] = useState<string | null>(p.options.length === 1 ? (p.options[0]?.name ?? null) : null);
  const [message, setMessage] = useState('');
  const [asking, setAsking] = useState(false);
  const send = useMutation({
    mutationFn: (body: { action: 'approved' | 'changes_requested'; option_name?: string | null; message?: string }) =>
      api<ProposalDto>(`/share/${token}/respond`, { body }),
    onSuccess: (d) => qc.setQueryData(['shared', token], d),
  });
  const brand = p.agency.brand_color || '#0F62AB';
  const r = p.response;
  const chosen = p.options.find((o) => o.name === r?.option_name);

  if (r?.action === 'approved') {
    return (
      <section className="mx-6 my-6 rounded-2xl bg-green-50 p-5 ring-1 ring-green-200 sm:mx-10 print:hidden">
        <p className="text-lg font-bold text-green-800">✓ You approved this trip</p>
        <p className="mt-1 text-sm text-green-900">
          {chosen ? `${chosen.name}${chosen.total_paise > 0 ? ` · ${rupees(chosen.total_paise)}` : ''}. ` : ''}
          {p.agency.name} will contact you to confirm the booking and payment. ({fmtDate(r.at)})
        </p>
      </section>
    );
  }

  return (
    <section className="mx-6 my-6 rounded-2xl p-5 ring-1 ring-slate-200 sm:mx-10 print:hidden" style={{ backgroundColor: `color-mix(in srgb, ${brand} 6%, white)` }}>
      {r?.action === 'changes_requested' && (
        <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          You asked for changes: “{r.message}”. {p.agency.name} will send you an updated plan on this same link.
        </p>
      )}
      <h2 className="text-lg font-bold text-slate-900">Happy with this plan?</h2>
      {p.options.length > 1 && (
        <fieldset className="mt-3 space-y-2">
          <legend className="text-sm text-slate-600">Choose your stay</legend>
          {p.options.map((o) => (
            <label key={o.name} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border bg-white px-4 py-2 text-sm ${choice === o.name ? 'border-2' : 'border-slate-200'}`} style={choice === o.name ? { borderColor: brand } : undefined}>
              <input type="radio" name="option" checked={choice === o.name} onChange={() => setChoice(o.name)} />
              <span className="font-semibold text-slate-900">{o.name}</span>
              <span className="ml-auto font-bold" style={{ color: brand }}>{o.total_paise > 0 ? rupees(o.total_paise) : 'On request'}</span>
            </label>
          ))}
        </fieldset>
      )}
      {asking && (
        <div className="mt-3">
          <TextArea label="What would you like changed?" value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={1000} />
        </div>
      )}
      {send.isError && <div className="mt-3"><ErrorNote message={send.error.message} /></div>}
      <div className="mt-4 flex flex-wrap gap-2">
        {!asking && (
          <Button
            variant="success"
            disabled={send.isPending || (p.options.length > 0 && !choice)}
            onClick={() => send.mutate({ action: 'approved', option_name: choice })}
          >
            {send.isPending ? 'Sending…' : 'Approve this trip'}
          </Button>
        )}
        {asking ? (
          <>
            <Button disabled={send.isPending || !message.trim()} onClick={() => send.mutate({ action: 'changes_requested', message })}>{send.isPending ? 'Sending…' : 'Send my request'}</Button>
            <Button variant="ghost" onClick={() => setAsking(false)}>Cancel</Button>
          </>
        ) : (
          <Button variant="secondary" className="!border-amber-300 !bg-amber-50 !text-amber-800 hover:!bg-amber-100" onClick={() => setAsking(true)}>Ask for changes</Button>
        )}
      </div>
      {p.options.length > 1 && !choice && !asking && <p className="mt-2 text-xs text-slate-500">Choose a stay above to approve.</p>}
    </section>
  );
}
