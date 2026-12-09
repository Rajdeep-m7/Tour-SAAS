import type { RequestHandler } from 'express';
import { can, type PermissionAction, type PermissionModule } from '@toursaas/contracts';
import { AppError } from '@/shared/errors/AppError';

/** Use after `authenticate`. Denies by default: only roles holding the permission pass. */
export const requirePermission =
  (module: PermissionModule, action: PermissionAction): RequestHandler =>
  (req, _res, next) => {
    if (!req.auth) return next(AppError.unauthorized());
    if (!can(req.auth.role, module, action)) return next(AppError.forbidden());
    next();
  };
