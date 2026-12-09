import express, { type Express } from 'express';
import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { HealthResponse } from '@toursaas/contracts';
import type { Env } from '@/config/env';
import { isDbConnected } from '@/config/db';
import { logger } from '@/shared/logger';
import { errorHandler } from '@/shared/errors';
import { authRouter } from '@/modules/auth/auth.routes';
import { teamRouter } from '@/modules/team/team.routes';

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
  // Exact-match allow-list. Other origins get no CORS headers at all (not just a mismatched one).
  app.use(
    cors({
      origin: (origin, callback) => callback(null, !origin || origin === env.WEB_ORIGIN),
      credentials: true,
    }),
  );
  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        // Accept a caller's id only if it is one short, plain token; otherwise make our own.
        // Stops log forging and header injection through a crafted x-request-id.
        const incoming = req.headers['x-request-id'];
        const id =
          typeof incoming === 'string' && /^[A-Za-z0-9._-]{8,64}$/.test(incoming)
            ? incoming
            : randomUUID();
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

  app.use('/api/auth', authRouter);
  app.use('/api/team', teamRouter);

  app.use((_req, res) => {
    res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Not found' } });
  });

  app.use(errorHandler);

  return app;
};
