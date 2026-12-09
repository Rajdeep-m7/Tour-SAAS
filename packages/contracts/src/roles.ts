import { z } from 'zod';

/** Roles inside one agency. Platform admins are a separate thing and never appear here. */
export const ROLE_KEYS = ['owner', 'admin', 'sales', 'operations', 'accounts'] as const;
export const roleKeySchema = z.enum(ROLE_KEYS);
export type RoleKey = z.infer<typeof roleKeySchema>;

export const PERMISSION_MODULES = [
  'itineraries',
  'customers',
  'leads',
  'bookings',
  'catalogue',
  'team',
  'settings',
] as const;
export type PermissionModule = (typeof PERMISSION_MODULES)[number];

export const PERMISSION_ACTIONS = ['read', 'add', 'edit', 'delete'] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

type Matrix = Record<RoleKey, Partial<Record<PermissionModule, readonly PermissionAction[]>>>;

const ALL = PERMISSION_ACTIONS;
const RW = ['read', 'add', 'edit'] as const;
const R = ['read'] as const;

/**
 * Who may do what. This is the single source of truth: the api enforces it and the web app
 * uses it only to hide buttons. Anything not listed is denied.
 */
export const PERMISSIONS: Matrix = {
  owner: {
    itineraries: ALL, customers: ALL, leads: ALL, bookings: ALL, catalogue: ALL, team: ALL, settings: ALL,
  },
  admin: {
    itineraries: ALL, customers: ALL, leads: ALL, bookings: ALL, catalogue: ALL,
    team: ['read', 'add', 'edit'], settings: ['read', 'edit'],
  },
  sales: { itineraries: RW, customers: RW, leads: RW, bookings: R, catalogue: R },
  operations: { itineraries: ['read', 'edit'], customers: R, bookings: RW, catalogue: ALL },
  accounts: { itineraries: R, customers: R, bookings: ALL },
};

export const can = (role: RoleKey, module: PermissionModule, action: PermissionAction): boolean =>
  PERMISSIONS[role][module]?.includes(action) ?? false;
