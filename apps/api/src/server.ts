import { env } from '@/config/env';
import { connectDb, disconnectDb } from '@/config/db';
import { logger } from '@/shared/logging/logger';
import { createApp } from '@/app';

const start = async (): Promise<void> => {
  await connectDb(env.MONGO_URI);

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`API listening on port ${env.PORT}`);
  });

  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    server.close(async () => {
      await disconnectDb();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

start().catch((err) => {
  logger.fatal({ err }, 'Failed to start the API');
  process.exit(1);
});
