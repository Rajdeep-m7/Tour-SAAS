import type { HealthResponse } from '@toursaas/contracts';
import type { DbProbePort } from '../../domain/dbProbe.port';

export class GetHealthUseCase {
  constructor(
    private readonly db: DbProbePort,
    private readonly now: () => Date = () => new Date(),
  ) {}

  execute(): HealthResponse {
    return {
      status: 'ok',
      timestamp: this.now().toISOString(),
      database: this.db.isConnected() ? 'connected' : 'disconnected',
    };
  }
}
