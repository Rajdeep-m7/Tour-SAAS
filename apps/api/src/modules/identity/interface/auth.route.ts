import { Router, type RequestHandler } from 'express';
import { ipRateLimit } from '@/shared/http/rateLimit';
import type { buildAuthController } from './auth.controller';

/** /api/auth. `authenticate` is handed in by the container, never imported from another module. */
export function buildAuthRouter(
  c: ReturnType<typeof buildAuthController>,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.post('/otp/request', ipRateLimit(20), c.requestOtp);
  router.post('/otp/verify', ipRateLimit(30), c.verifyOtp);
  router.post('/register', ipRateLimit(10), c.register);
  router.post('/select-org', ipRateLimit(30), c.selectOrg);
  router.post('/logout', c.logout);
  router.get('/me', authenticate, c.me);
  return router;
}
