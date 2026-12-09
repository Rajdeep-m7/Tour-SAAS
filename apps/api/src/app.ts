import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { env } from '@/config/env';
import { errorHandler, notFoundHandler } from '@/shared/http/error-handler';
import { httpLogger } from '@/shared/logging/httpLogger';
import { buildContainers, type ContainerOptions } from './container';
import { buildApiRouter } from './routes';

export type CreateAppOptions = ContainerOptions;

/**
 * Builds the Express app. It opens no port and no database connection, so tests can call it
 * directly; `server.ts` does the listening.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  app.disable('x-powered-by');
  // Behind a reverse proxy, set the number of proxies so req.ip is the visitor's address.
  if (process.env.TRUST_PROXY_HOPS) app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS));

  app.use(httpLogger());
  app.use(helmet());
  // Exact-match allow-list. Other origins get no CORS headers at all.
  app.use(
    cors({
      origin: (origin, callback) => callback(null, !origin || origin === env.WEB_ORIGIN),
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', buildApiRouter(buildContainers(options)));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
