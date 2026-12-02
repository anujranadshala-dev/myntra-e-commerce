/**
 * Creates or updates the Atlas Search index from the definition in src/modules/search/atlasSearch.ts.
 * Treat it like a migration: run it after changing the definition.
 *
 *   npm run search:sync        (needs an Atlas cluster in MONGODB_URI)
 *
 * The index builds asynchronously. The script waits until it's queryable, then the API
 * (SEARCH_ENGINE=auto) picks Atlas Search on its next start.
 */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/lib/db.js';
import { PRODUCT_SEARCH_DEFINITION, PRODUCT_SEARCH_INDEX } from '../src/modules/search/atlasSearch.js';
import { PRODUCT_VECTOR_INDEX, vectorIndexDefinition } from '../src/modules/assistant/retrieval.js';

/** Shape returned by $listSearchIndexes (the driver types it loosely). */
interface SearchIndexInfo {
  name: string;
  status?: string;
  queryable?: boolean;
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function main() {
  await connectDatabase(env.MONGODB_URI);
  const products = mongoose.connection.collection('products');

  let existing;
  try {
    existing = await products.listSearchIndexes(PRODUCT_SEARCH_INDEX).toArray();
  } catch (err) {
    console.error(
      '\nThis database does not support Atlas Search (a local mongod, for example).\n' +
        'Point MONGODB_URI at a MongoDB Atlas cluster (the free M0 tier works) and re-run.\n',
    );
    console.error(String((err as Error).message));
    process.exitCode = 1;
    return;
  }

  if (existing.length) {
    await products.updateSearchIndex(PRODUCT_SEARCH_INDEX, PRODUCT_SEARCH_DEFINITION);
    console.log(`Updating search index "${PRODUCT_SEARCH_INDEX}"…`);
  } else {
    await products.createSearchIndex({ name: PRODUCT_SEARCH_INDEX, definition: PRODUCT_SEARCH_DEFINITION });
    console.log(`Creating search index "${PRODUCT_SEARCH_INDEX}"…`);
  }

  // Vector index for the assistant's semantic search (type vectorSearch).
  const vectorDef = vectorIndexDefinition(env.EMBEDDING_DIMENSIONS);
  const vectorExisting = await products.listSearchIndexes(PRODUCT_VECTOR_INDEX).toArray();
  if (vectorExisting.length) await products.updateSearchIndex(PRODUCT_VECTOR_INDEX, vectorDef);
  else
    await products.createSearchIndex({
      name: PRODUCT_VECTOR_INDEX,
      type: 'vectorSearch',
      definition: vectorDef,
    });
  console.log(`Vector index "${PRODUCT_VECTOR_INDEX}" (${env.EMBEDDING_DIMENSIONS} dims, cosine) submitted.`);

  for (let i = 0; i < 60; i++) {
    const [index] = (await products.listSearchIndexes(PRODUCT_SEARCH_INDEX).toArray()) as SearchIndexInfo[];
    if (index?.queryable && index.status === 'READY') {
      console.log('✔ Search index is READY. Restart the API to switch to Atlas Search.');
      return;
    }
    process.stdout.write(`  status: ${index?.status ?? 'PENDING'}\r`);
    await sleep(5000);
  }
  console.log('\nStill building. Check the Atlas UI (Search tab). The API detects it once ready.');
}

main()
  .catch(err => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => disconnectDatabase());
