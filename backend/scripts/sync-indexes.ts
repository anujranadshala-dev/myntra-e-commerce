/**
 * Builds every model's indexes. In production `autoIndex` is off on purpose: index builds on a large
 * collection are expensive and shouldn't happen implicitly on every deploy. Run this once per schema change,
 * like a migration:
 *
 *   MONGODB_URI=<atlas uri> npm run db:indexes
 *
 * syncIndexes also DROPS indexes that are no longer in the schema, so the database matches the code.
 */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/lib/db.js';
// Importing the modules registers every model.
import '../src/modules/users/user.model.js';
import '../src/modules/auth/refreshToken.model.js';
import '../src/modules/products/product.model.js';
import '../src/modules/cart/cart.model.js';
import '../src/modules/wishlist/wishlist.js';
import '../src/modules/orders/order.model.js';
import '../src/modules/assistant/session.model.js';

async function main() {
  await connectDatabase(env.MONGODB_URI);
  for (const [name, model] of Object.entries(mongoose.models)) {
    const dropped = await model.syncIndexes();
    const indexes = await model.listIndexes();
    console.log(
      `${name.padEnd(14)} ${indexes.length} indexes${dropped.length ? ` (dropped stale: ${dropped.join(', ')})` : ''}`,
    );
  }
  console.log(
    '✔ Indexes in sync. On Atlas, also run `npm run search:sync` for Atlas Search + vector indexes.',
  );
}

main()
  .catch(err => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => disconnectDatabase());
