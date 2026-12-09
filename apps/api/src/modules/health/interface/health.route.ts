import { Router } from 'express';
import type { GetHealthUseCase } from '../application/usecases/getHealth.usecase';

export function buildHealthRouter(getHealth: GetHealthUseCase): Router {
  const router = Router();
  router.get('/', (_req, res) => {
    res.status(200).json(getHealth.execute());
  });
  return router;
}
