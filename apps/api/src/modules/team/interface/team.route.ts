import { Router, type RequestHandler } from 'express';
import { asyncHandler } from '@/shared/http/asyncHandler';
import { requirePermission } from '@/shared/http/authorize.middleware';
import type { ListTeamUseCase } from '../application/usecases/listTeam.usecase';

/** /api/team. Every route needs a session; the agency is set by `authenticate`. */
export function buildTeamRouter(listTeam: ListTeamUseCase, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);
  router.get(
    '/members',
    requirePermission('team', 'read'),
    asyncHandler(async (_req, res) => {
      res.json({ success: true, data: await listTeam.execute() });
    }),
  );
  return router;
}
