import { describe, expect, it } from 'vitest';
import { PERMISSION_ACTIONS, PERMISSION_MODULES, PERMISSIONS, ROLE_KEYS, can } from './roles';

describe('permission matrix', () => {
  it('owner can do everything', () => {
    for (const m of PERMISSION_MODULES) for (const a of PERMISSION_ACTIONS) expect(can('owner', m, a)).toBe(true);
  });

  it('admin can do everything except delete team members or settings', () => {
    expect(can('admin', 'itineraries', 'delete')).toBe(true);
    expect(can('admin', 'team', 'add')).toBe(true);
    expect(can('admin', 'team', 'delete')).toBe(false);
    expect(can('admin', 'settings', 'edit')).toBe(true);
    expect(can('admin', 'settings', 'delete')).toBe(false);
  });

  it('sales works leads and itineraries but never touches team, settings or deletes', () => {
    expect(can('sales', 'leads', 'add')).toBe(true);
    expect(can('sales', 'itineraries', 'edit')).toBe(true);
    expect(can('sales', 'itineraries', 'delete')).toBe(false);
    expect(can('sales', 'team', 'read')).toBe(false);
    expect(can('sales', 'settings', 'read')).toBe(false);
    expect(can('sales', 'bookings', 'add')).toBe(false);
  });

  it('accounts handles bookings but cannot see leads or the team', () => {
    expect(can('accounts', 'bookings', 'edit')).toBe(true);
    expect(can('accounts', 'leads', 'read')).toBe(false);
    expect(can('accounts', 'team', 'read')).toBe(false);
  });

  it('operations manages the catalogue and bookings but not leads', () => {
    expect(can('operations', 'catalogue', 'delete')).toBe(true);
    expect(can('operations', 'bookings', 'add')).toBe(true);
    expect(can('operations', 'leads', 'read')).toBe(false);
  });

  it('denies by default: a module a role does not list is not allowed', () => {
    for (const role of ROLE_KEYS) {
      if (role === 'owner' || role === 'admin') continue;
      expect(can(role, 'team', 'delete')).toBe(false);
      expect(can(role, 'settings', 'delete')).toBe(false);
    }
  });

  it('every role defines only known modules and actions', () => {
    for (const role of ROLE_KEYS) {
      for (const [module, actions] of Object.entries(PERMISSIONS[role])) {
        expect(PERMISSION_MODULES as readonly string[]).toContain(module);
        for (const a of actions ?? []) expect(PERMISSION_ACTIONS as readonly string[]).toContain(a);
      }
    }
  });

  it('no role can edit or delete something it cannot read', () => {
    for (const role of ROLE_KEYS) {
      for (const m of PERMISSION_MODULES) {
        if (!can(role, m, 'read')) {
          for (const a of ['add', 'edit', 'delete'] as const) expect(can(role, m, a)).toBe(false);
        }
      }
    }
  });
});
