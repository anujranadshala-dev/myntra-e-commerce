import mongoose, { type ClientSession } from 'mongoose';

/**
 * Runs `fn` in a multi-document ACID transaction (requires a replica set, which is why every environment runs one).
 *
 * `withTransaction` retries the whole callback on TransientTransactionError (e.g. a write conflict when two
 * checkouts touch the same product) and retries the commit on UnknownTransactionCommitResult.
 * So `fn` must be safe to re-run: no external side effects (HTTP calls, emails) inside it.
 */
export async function withTransaction<T>(fn: (session: ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(
      async () => {
        result = await fn(session);
      },
      { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
    );
    return result;
  } finally {
    await session.endSession();
  }
}
