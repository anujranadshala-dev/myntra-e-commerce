/**
 * Runs before every test file: gives each Vitest worker its own database on the shared
 * in-memory replica set (so files can run in parallel), then connects Mongoose.
 */
import { afterAll, beforeAll, inject } from 'vitest';

const uri = new URL(inject('mongoUri'));
uri.pathname = `/test_${process.env.VITEST_POOL_ID ?? '0'}`;

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.MONGODB_URI = uri.toString();
process.env.JWT_ACCESS_SECRET = 'test-secret-that-is-at-least-32-characters-long';
process.env.BCRYPT_ROUNDS = '4'; // fast hashing in tests
process.env.GOOGLE_CLIENT_ID = ''; // Google sign-in off: tests use a stub verifier (see google.test.ts)

const { default: mongoose } = await import('mongoose');
const { connectDatabase, disconnectDatabase } = await import('../lib/db.js');

beforeAll(async () => {
  await connectDatabase(process.env.MONGODB_URI!);
  await mongoose.connection.dropDatabase();
  // Build every registered model's indexes up front: tests rely on unique/text indexes.
  await mongoose.connection.syncIndexes();
});

afterAll(async () => {
  await disconnectDatabase();
});
