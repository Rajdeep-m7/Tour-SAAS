import type { RequestHandler } from 'express';
import type { RoleKey } from '@toursaas/contracts';
import { AppError } from '@/shared/errors/AppError';
import { runWithTenant } from '@/shared/tenant/context';
import { asyncHandler } from './asyncHandler';

export const SESSION_COOKIE = 'session';

/** Who is calling, and as which agency. Set by `authenticate`, never read from the request. */
export interface AuthContext {
  userId: string;
  orgId: string;
  role: RoleKey;
}

/** Turns a session token into an AuthContext, or throws. Supplied by the identity module. */
export type SessionResolver = (token: string) => Promise<AuthContext>;

/**
 * Requires a valid session, then runs the rest of the request as that agency, so every
 * tenant-scoped query downstream can only see that agency's data.
 */
export const createAuthenticate = (resolve: SessionResolver): RequestHandler =>
  asyncHandler(async (req, _res, next) => {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    if (typeof token !== 'string' || !token) throw AppError.unauthorized();
    req.auth = await resolve(token);
    runWithTenant(req.auth.orgId, () => next());
  });
