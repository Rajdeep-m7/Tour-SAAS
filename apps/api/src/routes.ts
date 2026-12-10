import { Router } from 'express';
import type { AppContainers } from './container';

/** Mounts every module's router under /api/<module>. */
export function buildApiRouter(containers: AppContainers): Router {
  const router = Router();
  router.use('/health', containers.health.buildRouter());
  router.use('/auth', containers.identity.buildRouter());
  router.use('/team', containers.team.buildRouter());
  router.use('/settings', containers.settings.buildRouter());
  router.use('/customers', containers.customers.buildRouter());
  router.use('/leads', containers.leads.buildRouter());
  router.use('/catalogue', containers.catalogue.buildRouter());
  router.use('/itineraries', containers.itineraries.buildRouter());
  router.use('/bookings', containers.bookings.buildRouter());
  router.use('/notifications', containers.notifications.buildRouter());
  router.use('/dashboard', containers.dashboard.buildRouter());
  router.use('/platform', containers.platform.buildRouter());
  router.use('/share', containers.itineraries.buildSharedRouter());
  return router;
}
