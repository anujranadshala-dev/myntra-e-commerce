/**
 * Generates Gemini embeddings for products (semantic search for the assistant).
 *
 *   npm run embed                   # top 500 products by popularity
 *   EMBED_LIMIT=5000 npm run embed  # more (watch your API quota)
 *
 * - Incremental: a product is re-embedded only when its text, the model or the dimension changes (hash check).
 * - Popular products first: the most valuable vectors are created before any quota runs out.
 * - Retries with exponential backoff on rate limits (429) and transient errors.
 * Needs GEMINI_API_KEY in backend/.env.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/lib/db.js';
import { Product } from '../src/modules/products/product.model.js';
import { embeddingHash, getEmbedder, productDocumentText } from '../src/modules/assistant/embeddings.js';

const LIMIT = Number(process.env.EMBED_LIMIT ?? 500);
const CONCURRENCY = Number(process.env.EMBED_CONCURRENCY ?? 3);
const MAX_RETRIES = 5;

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const status = (err as { status?: number }).status;
      const retryable = status === 429 || (status !== undefined && status >= 500) || status === undefined;
      if (!retryable || attempt >= MAX_RETRIES) throw err;
      const delay = Math.min(30_000, 1000 * 2 ** attempt) + Math.random() * 500;
      process.stdout.write(`\n  ${status ?? 'network'} error, retrying in ${Math.round(delay / 1000)}s…`);
      await sleep(delay);
    }
  }
}

async function main() {
  const embedder = getEmbedder();
  if (!embedder) {
    console.error(
      process.env.CI
        ? 'GEMINI_API_KEY is not set. Add it as a repository secret: Settings → Secrets and variables → Actions.'
        : 'GEMINI_API_KEY is not set in backend/.env. Get one at https://aistudio.google.com/apikey',
    );
    process.exitCode = 1;
    return;
  }
  await connectDatabase(env.MONGODB_URI);

  const products = await Product.find({ isActive: true })
    .sort({ ratingsCount: -1 })
    .limit(LIMIT)
    .select('title brand category gender subCategory tags description +embeddingHash')
    .lean();

  const todo = products
    .map(p => {
      const text = productDocumentText(p);
      return {
        id: p._id,
        text,
        hash: embeddingHash(text, embedder.model, embedder.dimensions),
        current: p.embeddingHash,
      };
    })
    .filter(p => p.hash !== p.current);

  console.log(
    `${products.length} products considered · ${todo.length} need embedding (${embedder.model}, ${embedder.dimensions} dims)`,
  );

  let done = 0;
  let failed = 0;
  const started = Date.now();
  const queue = [...todo];

  // A small worker pool. Gemini Embedding 2 takes one input per call.
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let item = queue.shift(); item; item = queue.shift()) {
        try {
          const embedding = await withRetry(() => embedder.embed(item.text));
          await Product.updateOne({ _id: item.id }, { $set: { embedding, embeddingHash: item.hash } });
          done++;
        } catch (err) {
          failed++;
          console.error(`\n  failed ${item.id}: ${(err as Error).message}`);
        }
        process.stdout.write(`\r  embedded ${done}/${todo.length}${failed ? ` (${failed} failed)` : ''}`);
      }
    }),
  );

  console.log(
    `\n✔ Done in ${Math.round((Date.now() - started) / 1000)}s. The in-memory vector index refreshes within 5 minutes (or restart the API).`,
  );
  console.log('  On Atlas, also run `npm run search:sync` to create the vector index.');
}

main()
  .catch(err => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => disconnectDatabase());
