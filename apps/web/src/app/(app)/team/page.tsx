'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { TeamMemberDto } from '@toursaas/contracts';
import { Badge, DataTable, EmptyState, ErrorNote, PageHeader, Pager, Td, Tr } from '@/components/ui';
import { api } from '@/lib/api';

const LIMIT = 20;

export default function TeamPage() {
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ['team'], queryFn: () => api<TeamMemberDto[]>('/team/members') });

  return (
    <>
      <PageHeader title="Team" />
      {q.isLoading && <p className="text-slate-500">Loading…</p>}
      {q.isError && <ErrorNote message={q.error.message} />}
      {q.data && q.data.length === 0 && <EmptyState title="No team members yet" />}
      {q.data && q.data.length > 0 && (
        <DataTable headers={['Name', 'Mobile', 'Role', 'Status']} minWidth={480}>
          {q.data.slice((page - 1) * LIMIT, page * LIMIT).map((m) => (
            <Tr key={m.id}>
              <Td className="font-medium text-slate-900">{m.name ?? '—'}</Td>
              <Td>{m.phone}</Td>
              <Td><Badge tone={m.role === 'owner' ? 'green' : 'slate'}>{m.role}</Badge></Td>
              <Td><Badge tone={m.status === 'active' ? 'green' : 'amber'}>{m.status}</Badge></Td>
            </Tr>
          ))}
        </DataTable>
      )}
      {q.data && <Pager page={page} limit={LIMIT} total={q.data.length} onPage={setPage} />}
    </>
  );
}
