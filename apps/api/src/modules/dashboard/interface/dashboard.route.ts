import { Router, type RequestHandler } from 'express';
import { asyncHandler } from '@/shared/http/asyncHandler';
import type { GetDashboardUseCase } from '../application/dashboard.usecase';

/** /api/dashboard. Any signed-in person; the content depends on their role. */
export function buildDashboardRouter(get: GetDashboardUseCase, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);
  router.get('/', asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, data: await get.execute(req.auth!) });
  }));
  return router;
}
