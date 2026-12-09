import type { Router } from 'express';
import { GetHealthUseCase } from './application/usecases/getHealth.usecase';
import type { HealthPublicContract } from './health.public';
import { MongooseDbProbe } from './infrastructure/mongooseDbProbe.adapter';
import { buildHealthRouter } from './interface/health.route';

export interface HealthContainer {
  contract: HealthPublicContract;
  buildRouter: () => Router;
}

export function buildHealthContainer(): HealthContainer {
  const probe = new MongooseDbProbe();
  const getHealth = new GetHealthUseCase(probe);
  return { contract: { databaseIsUp: () => probe.isConnected() }, buildRouter: () => buildHealthRouter(getHealth) };
}
