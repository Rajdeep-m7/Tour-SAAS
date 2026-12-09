import express, { type ErrorRequestHandler, type Express } from 'express';
import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { HealthResponse } from '@toursaas/contracts';
import type { Env } from '@/config/env';
import { isDbConnected } from '@/config/db';
import { logger } from '@/shared/logger';

/**
 * Builds the Express app. Kept separate from server.ts so tests can call it without
 * opening a port or a database connection.
 */
export const createApp = (env: Pick<Env, 'NODE_ENV' | 'WEB_ORIGIN'>): Express => {
  const app = express();

  app.disable('x-powered-by');
  // Behind a reverse proxy, set the number of proxies so req.ip is the visitor's address.
  if (process.env.TRUST_PROXY_HOPS) app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS));

  app.use(helmet());
  app.use(cors({ origin: env.WEB_ORIGIN, credentials: true }));
  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = (req.headers['x-request-id'] as string | undefined) ?? randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const body: HealthResponse = {
      status: 'ok',
      timestamp: new Date().toISOString(),
      database: isDbConnected() ? 'connected' : 'disconnected',
    };
    res.status(200).json(body);
  });

  app.use((_req, res) => {
    res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Not found' } });
  });

  // One place for errors: clients get a generic message and a request id, never internals.
  const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
    req.log.error({ err }, 'Unhandled error');
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong', request_id: req.id },
    });
  };
  app.use(errorHandler);

  return app;
};
