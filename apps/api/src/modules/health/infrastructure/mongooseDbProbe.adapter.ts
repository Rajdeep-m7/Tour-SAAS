import mongoose from 'mongoose';
import type { DbProbePort } from '../domain/dbProbe.port';

export class MongooseDbProbe implements DbProbePort {
  isConnected(): boolean {
    return mongoose.connection.readyState === 1;
  }
}
