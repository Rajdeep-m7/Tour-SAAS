import { Router, type RequestHandler } from 'express';
import { markReadSchema } from '@toursaas/contracts';
import { asyncHandler } from '@/shared/http/asyncHandler';
import { parse } from '@/shared/http/validate';
import type { NotificationService } from '../application/notifications.usecases';

/** /api/notifications. Anyone signed in may read their own; what shows depends on their role. */
export function buildNotificationsRouter(svc: NotificationService, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);
  router.get('/', asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, data: await svc.list(req.auth!) });
  }));
  router.post('/read', asyncHandler(async (req, res) => {
    res.json({ success: true, data: await svc.markRead(req.auth!, parse(markReadSchema, req.body)) });
  }));
  return router;
}
