import { Router } from 'express';
import type { AppContainers } from './container';

/** Mounts every module's router under /api/<module>. */
export function buildApiRouter(containers: AppContainers): Router {
  const router = Router();
  router.use('/health', containers.health.buildRouter());
  router.use('/auth', containers.identity.buildRouter());
  router.use('/team', containers.team.buildRouter());
  return router;
}
