'use client';

import { useQuery } from '@tanstack/react-query';
import { can, type MeResponse, type PermissionAction, type PermissionModule } from '@toursaas/contracts';
import { api, ApiError } from './api';

/** Who is signed in. `data` is undefined while loading; `unauthenticated` is true after a 401. */
export function useMe() {
  const q = useQuery({
    queryKey: ['me'],
    queryFn: () => api<MeResponse>('/auth/me'),
    retry: false,
    staleTime: 60_000,
  });
  const unauthenticated = q.error instanceof ApiError && q.error.status === 401;
  const allowed = (module: PermissionModule, action: PermissionAction = 'read') =>
    q.data ? can(q.data.role, module, action) : false;
  return { ...q, unauthenticated, allowed };
}
