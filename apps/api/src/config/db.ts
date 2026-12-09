import mongoose from 'mongoose';
import { logger } from '@/shared/logging/logger';

export const isDbConnected = (): boolean => mongoose.connection.readyState === 1;

export const connectDb = async (uri: string | undefined): Promise<void> => {
  if (!uri) {
    logger.warn('MONGO_URI is not set: starting without a database');
    return;
  }
  await mongoose.connect(uri);
  logger.info('MongoDB connected');
};

export const disconnectDb = async (): Promise<void> => {
  await mongoose.disconnect();
};
