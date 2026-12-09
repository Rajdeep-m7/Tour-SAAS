import type { RequestHandler } from 'express';
import { can, type PermissionAction, type PermissionModule, type RoleKey } from '@toursaas/contracts';
import { asyncHandler, forbidden, unauthorized } from '@/shared/errors';
import { runWithTenant, withTenant } from '@/shared/tenant/context';
import { Organization } from '@/modules/organizations/organization.model';
import { User } from '@/modules/users/user.model';
import { Membership } from '@/modules/memberships/membership.model';
import { verifySession } from './tokens';

export const SESSION_COOKIE = 'session';

export interface AuthContext {
  userId: string;
  orgId: string;
  role: RoleKey;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/**
 * Requires a valid session, then runs the rest of the request as that agency.
 * The person, membership and agency are re-checked on every request, so removing someone or
 * suspending an agency takes effect at once instead of when their token expires.
 */
export const authenticate: RequestHandler = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== 'string' || !token) throw unauthorized();
  const { userId, orgId } = await verifySession(token);

  const [user, org] = await Promise.all([User.findById(userId), Organization.findById(orgId)]);
  if (!user || user.status !== 'active') throw unauthorized();
  if (!org) throw unauthorized();
  if (org.status !== 'active') throw forbidden('This agency is suspended', 'ORG_SUSPENDED');

  const membership = await withTenant(orgId, () => Membership.findOne({ user_id: userId, status: 'active' }));
  if (!membership) throw unauthorized();

  req.auth = { userId, orgId, role: membership.role_key as RoleKey };
  // Everything after this point, including async work, can only see this agency's data.
  runWithTenant(orgId, () => next());
});

/** Use after authenticate. Denies by default: only roles with the permission pass. */
export const requirePermission =
  (module: PermissionModule, action: PermissionAction): RequestHandler =>
  (req, _res, next) => {
    if (!req.auth) return next(unauthorized());
    if (!can(req.auth.role, module, action)) return next(forbidden());
    next();
  };
