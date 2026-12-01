/**
 * Zero-install local MongoDB for development: a single-node *replica set* (needed for transactions),
 * with data persisted in backend/.mongo-data. The first run downloads a MongoDB binary (~100 MB).
 *
 *   npm run db:dev       # keep running in one terminal
 *   npm run dev          # in another terminal
 *
 * Alternatives: `docker compose up mongo` from the repo root, or a free MongoDB Atlas cluster.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const PORT = Number(process.env.DEV_DB_PORT ?? 27017);
// One folder per port: the replica-set config stored on disk remembers the member's host:port.
const dbPath = resolve(import.meta.dirname, '..', '.mongo-data', String(PORT));
mkdirSync(dbPath, { recursive: true });

const replSet = await MongoMemoryReplSet.create({
  replSet: { name: 'rs0', count: 1, storageEngine: 'wiredTiger' },
  instanceOpts: [{ port: PORT, dbPath }],
});

console.log(
  `\nMongoDB dev replica set running.\n  MONGODB_URI=mongodb://127.0.0.1:${PORT}/myntra?replicaSet=rs0\n  Data: ${dbPath}\n  Ctrl+C to stop.\n`,
);

const stop = async () => {
  await replSet.stop({ doCleanup: false }); // keep data between runs
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
