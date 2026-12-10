'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import type { ProposalDto } from '@toursaas/contracts';
import { BackLink } from '@/components/BackLink';
import { Proposal } from '@/components/Proposal';
import { Button, ErrorNote } from '@/components/ui';
import { api } from '@/lib/api';

export default function ItineraryPreviewPage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: ['preview', id], queryFn: () => api<ProposalDto>(`/itineraries/${id}/preview`), staleTime: 0 });

  if (q.isError) return <ErrorNote message={q.error.message} />;
  if (!q.data) return <p className="text-sm text-slate-500">Loading preview…</p>;
  return (
    <div>
      <div className="mx-auto mb-4 flex max-w-4xl flex-wrap items-center justify-between gap-2 print:hidden">
        <div>
          <BackLink href={`/itineraries/${id}`}>Back to editing</BackLink>
          <p className="text-sm text-slate-500">This is what your customer will see. Saved changes only.</p>
        </div>
        <Button onClick={() => window.print()}>Print or save as PDF</Button>
      </div>
      <Proposal p={q.data} />
    </div>
  );
}
