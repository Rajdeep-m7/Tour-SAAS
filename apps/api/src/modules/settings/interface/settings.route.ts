import { Router, type RequestHandler } from 'express';
import { updateAgencyProfileBodySchema } from '@toursaas/contracts';
import { asyncHandler } from '@/shared/http/asyncHandler';
import { requirePermission } from '@/shared/http/authorize.middleware';
import { parse } from '@/shared/http/validate';
import type { GetAgencyProfileUseCase, UpdateAgencyProfileUseCase } from '../application/usecases/agencyProfile.usecases';
import type { GetPlanInfoUseCase } from '../application/usecases/getPlanInfo.usecase';

export interface SettingsRouteDeps {
  getProfile: GetAgencyProfileUseCase;
  updateProfile: UpdateAgencyProfileUseCase;
  getPlan: GetPlanInfoUseCase;
}

/** /api/settings. Owner and admin only (the `settings` permission). */
export function buildSettingsRouter(d: SettingsRouteDeps, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.get(
    '/agency',
    requirePermission('settings', 'read'),
    asyncHandler(async (req, res) => {
      res.json({ success: true, data: await d.getProfile.execute(req.auth!.orgId) });
    }),
  );

  router.put(
    '/agency',
    requirePermission('settings', 'edit'),
    asyncHandler(async (req, res) => {
      const patch = parse(updateAgencyProfileBodySchema, req.body);
      res.json({ success: true, data: await d.updateProfile.execute(req.auth!.orgId, patch) });
    }),
  );

  router.get(
    '/plan',
    requirePermission('settings', 'read'),
    asyncHandler(async (req, res) => {
      res.json({ success: true, data: await d.getPlan.execute(req.auth!.orgId) });
    }),
  );

  return router;
}
