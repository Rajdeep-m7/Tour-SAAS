'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import type { AuditPage } from '@toursaas/contracts';
import { Badge, DataTable, EmptyState, ErrorNote, PageHeader, Pager, Td, Tr } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';
import { AUDIT_ACTION_LABEL, AUDIT_ACTION_TONE } from '@/lib/platform';

const LIMIT = 20;

export default function AuditPageRoute() {
  // useSearchParams needs a Suspense boundary so the page can still be prepared in advance.
  return (
    <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
      <AuditLog />
    </Suspense>
  );
}

function AuditLog() {
  const orgId = useSearchParams().get('org_id') ?? '';
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
  if (orgId) params.set('org_id', orgId);
  const list = useQuery({
    queryKey: ['platform', 'audit', orgId, page],
    queryFn: () => api<AuditPage>(`/platform/audit?${params}`),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title="Audit log"
        action={orgId && <Link href="/platform/audit" className="text-sm text-brand-700 hover:underline">Show every agency</Link>}
      />
      {list.isError && <ErrorNote message={list.error.message} />}
      {list.isLoading && <p className="text-slate-500">Loading…</p>}
      {list.data && list.data.items.length === 0 && (
        <EmptyState title="Nothing logged yet" hint="Every plan change, suspension and reactivation is recorded here, with who did it." />
      )}
      {list.data && list.data.items.length > 0 && (
        <DataTable headers={['When', 'Agency', 'What', 'Details', 'By']} minWidth={760}>
          {list.data.items.map((e) => (
            <Tr key={e.id}>
              <Td className="whitespace-nowrap">{fmtDateTime(e.at)}</Td>
              <Td className="font-medium text-slate-900">
                <Link href={`/platform/agencies/${e.org_id}`} className="hover:underline">{e.org_name}</Link>
              </Td>
              <Td><Badge tone={AUDIT_ACTION_TONE[e.action]}>{AUDIT_ACTION_LABEL[e.action]}</Badge></Td>
              <Td>
                {e.summary}
                {e.note && <span className="block text-xs text-slate-500">“{e.note}”</span>}
              </Td>
              <Td className="whitespace-nowrap">{e.by}</Td>
            </Tr>
          ))}
        </DataTable>
      )}
      {list.data && <Pager page={page} limit={LIMIT} total={list.data.total} onPage={setPage} />}
    </>
  );
}
