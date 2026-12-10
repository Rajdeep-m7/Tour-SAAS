'use client';

import { useQuery } from '@tanstack/react-query';
import { PLANS, type AgencyStatus, type AuditAction, type PlatformMeDto } from '@toursaas/contracts';
import { api, ApiError } from './api';

/** Who is signed in as platform admin. `unauthenticated` is true after a 401. */
export function usePlatformMe() {
  const q = useQuery({
    queryKey: ['platform', 'me'],
    queryFn: () => api<PlatformMeDto>('/platform/me'),
    retry: false,
    staleTime: 60_000,
  });
  return { ...q, unauthenticated: q.error instanceof ApiError && q.error.status === 401 };
}

export const planName = (key: string): string => (key in PLANS ? PLANS[key as keyof typeof PLANS].name : key);

export const AGENCY_STATUS_LABEL: Record<AgencyStatus, string> = { active: 'Active', suspended: 'Suspended' };
export const AGENCY_STATUS_TONE: Record<AgencyStatus, 'green' | 'red'> = { active: 'green', suspended: 'red' };

export const AUDIT_ACTION_LABEL: Record<AuditAction, string> = {
  plan_changed: 'Plan changed',
  suspended: 'Suspended',
  reactivated: 'Reactivated',
  renamed: 'Renamed',
  note_updated: 'Note updated',
  member_disabled: 'Person switched off',
  member_enabled: 'Person switched on',
  payment_recorded: 'Payment',
  limits_changed: 'Limits changed',
  owner_changed: 'Owner changed',
};
export const AUDIT_ACTION_TONE: Record<AuditAction, 'blue' | 'red' | 'green' | 'slate'> = {
  payment_recorded: 'green',
  limits_changed: 'blue',
  owner_changed: 'slate',
  plan_changed: 'blue',
  suspended: 'red',
  reactivated: 'green',
  renamed: 'slate',
  note_updated: 'slate',
  member_disabled: 'red',
  member_enabled: 'green',
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = { upi: 'UPI', bank: 'Bank transfer', cash: 'Cash', card: 'Card', other: 'Other' };

/** "Today", "3 days ago", "2 months ago", or "Never" for a sign-in moment. */
export function lastSeen(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months < 12 ? `${months} month${months === 1 ? '' : 's'} ago` : `${Math.floor(months / 12)}+ year${months >= 24 ? 's' : ''} ago`;
}

/** Tone for "how long since anyone signed in": quiet agencies stand out. */
export const lastSeenTone = (iso: string | null | undefined): 'green' | 'amber' | 'red' | 'slate' => {
  if (!iso) return 'slate';
  const days = (Date.now() - new Date(iso).getTime()) / 86_400_000;
  return days <= 7 ? 'green' : days <= 30 ? 'amber' : 'red';
};

export const ROLE_LABEL: Record<string, string> = {
  owner: 'Owner',
  admin: 'Admin',
  sales: 'Sales',
  operations: 'Operations',
  accounts: 'Accounts',
};
export const MEMBER_STATUS_TONE: Record<string, 'green' | 'amber' | 'red'> = { active: 'green', invited: 'amber', disabled: 'red' };
