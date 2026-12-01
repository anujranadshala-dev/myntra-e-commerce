import mongoose from 'mongoose';
import { logger } from './logger.js';

const log = logger.child({ module: 'db' });

// Reject unknown query filter fields instead of silently ignoring them.
mongoose.set('strictQuery', true);

mongoose.connection.on('connected', () => log.info('MongoDB connected'));
mongoose.connection.on('disconnected', () => log.warn('MongoDB disconnected'));
mongoose.connection.on('reconnected', () => log.info('MongoDB reconnected'));
mongoose.connection.on('error', err => log.error({ err }, 'MongoDB connection error'));

export async function connectDatabase(uri: string): Promise<typeof mongoose> {
  return mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10_000,
    maxPoolSize: 20,
    // Indexes are created explicitly with a sync script/migration (Phase 2), not on every boot in prod.
    autoIndex: process.env.NODE_ENV !== 'production',
  });
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}

/** 1 = connected. Used by the readiness probe. */
export const isDatabaseReady = () => mongoose.connection.readyState === mongoose.ConnectionStates.connected;

export async function pingDatabase(): Promise<number> {
  const db = mongoose.connection.db;
  if (!db) throw new Error('Database not initialised');
  const start = performance.now();
  await db.admin().ping();
  return Math.round(performance.now() - start);
}
