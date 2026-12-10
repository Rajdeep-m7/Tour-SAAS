'use client';

import { useQuery } from '@tanstack/react-query';
import type { TeamMemberDto } from '@toursaas/contracts';
import { api } from './api';
import { useMe } from './session';

/** The team, for "assign to". Roles without team access (sales) get nothing and the screen hides the choice. */
export function useTeam() {
  const { allowed } = useMe();
  const canSee = allowed('team', 'read');
  const q = useQuery({
    queryKey: ['team'],
    queryFn: () => api<TeamMemberDto[]>('/team/members'),
    enabled: canSee,
  });
  return { members: (q.data ?? []).filter((m) => m.status === 'active'), canSee };
}
