'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import type { ProposalDto } from '@toursaas/contracts';
import { Proposal } from '@/components/Proposal';
import { ProposalResponsePanel } from '@/components/ProposalResponse';
import { api } from '@/lib/api';

/** The customer's page. No login; the link is the key. */
export default function SharedProposalPage() {
  const { token } = useParams<{ token: string }>();
  const q = useQuery({ queryKey: ['shared', token], queryFn: () => api<ProposalDto>(`/share/${token}`), staleTime: 0, retry: false });

  if (q.isError) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-6 text-center">
        <div>
          <p className="text-lg font-semibold text-slate-900">This link is not available</p>
          <p className="mt-1 text-sm text-slate-500">Please ask your travel agent to send it again.</p>
        </div>
      </main>
    );
  }
  if (!q.data) return <main className="grid min-h-screen place-items-center bg-slate-50 text-sm text-slate-500">Loading your trip…</main>;
  return (
    <main className="min-h-screen bg-slate-50 px-3 py-6 print:bg-white print:p-0">
      <div className="mx-auto mb-3 flex max-w-4xl justify-end print:hidden">
        <button type="button" onClick={() => window.print()} className="text-sm text-slate-600 underline">Download or print</button>
      </div>
      <Proposal p={q.data}><ProposalResponsePanel p={q.data} token={token} /></Proposal>
    </main>
  );
}
