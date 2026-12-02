import mongoose, { Types, type PipelineStage, type QueryFilter } from 'mongoose';
import { logger } from '../../lib/logger.js';
import { Product, type ProductAttrs } from '../products/product.model.js';
import { ListProductsQuery } from '../products/product.schema.js';
import { listProducts } from '../products/product.service.js';
import { cosineSimilarity, getEmbedder, queryText } from './embeddings.js';

/*
 * Hybrid retrieval = semantic (vector) + lexical (keyword), fused with Reciprocal Rank Fusion.
 *
 *  vector:  understands intent ("something for a beach wedding" ≈ linen shirts, light colours)
 *  keyword: exact names, brands and numbers ("Roadster", "Air Max 90")
 *  RRF:     score(d) = Σ 1 / (k + rank_i(d)). Uses ranks only, so the two score scales never need calibrating.
 *
 * Vector backend: Atlas $vectorSearch when the products_vector index exists, otherwise an in-memory
 * cosine scan over embedded products (fine for dev catalogues). With no embeddings at all, keyword only.
 */

export const PRODUCT_VECTOR_INDEX = 'products_vector';
const RRF_K = 60;
const CANDIDATES = 24;

export const vectorIndexDefinition = (dimensions: number) => ({
  fields: [
    { type: 'vector', path: 'embedding', numDimensions: dimensions, similarity: 'cosine' },
    // Pre-filters: applied inside the ANN search, so filtering doesn't starve the result set.
    { type: 'filter', path: 'isActive' },
    { type: 'filter', path: 'category' },
    { type: 'filter', path: 'gender' },
    { type: 'filter', path: 'price' },
  ],
});

export interface RetrievalFilters {
  category?: string;
  gender?: string;
  minPrice?: number;
  maxPrice?: number;
}

// ---------------------------------------------------------------------------------------------
// Vector backends
// ---------------------------------------------------------------------------------------------

let vectorBackend: 'atlas' | 'memory' = 'memory';

export async function detectVectorBackend() {
  try {
    const idx = await mongoose.connection
      .collection('products')
      .listSearchIndexes(PRODUCT_VECTOR_INDEX)
      .toArray();
    vectorBackend = idx.some(i => (i as { queryable?: boolean }).queryable) ? 'atlas' : 'memory';
  } catch {
    vectorBackend = 'memory';
  }
  logger.info({ vectorBackend }, `Assistant vector search: ${vectorBackend}`);
  return vectorBackend;
}
export const getVectorBackend = () => vectorBackend;
export const setVectorBackendForTests = (b: 'atlas' | 'memory') => {
  vectorBackend = b;
};

function filterToQuery(f: RetrievalFilters): QueryFilter<ProductAttrs> {
  return {
    isActive: true,
    ...(f.category ? { category: f.category } : {}),
    ...(f.gender
      ? { gender: f.gender === 'Men' || f.gender === 'Women' ? { $in: [f.gender, 'Unisex'] } : f.gender }
      : {}),
    ...(f.minPrice !== undefined || f.maxPrice !== undefined
      ? {
          price: {
            ...(f.minPrice !== undefined ? { $gte: f.minPrice } : {}),
            ...(f.maxPrice !== undefined ? { $lte: f.maxPrice } : {}),
          },
        }
      : {}),
  } as QueryFilter<ProductAttrs>;
}

async function atlasVectorCandidates(vector: number[], f: RetrievalFilters): Promise<string[]> {
  const rows = await Product.aggregate<{ _id: Types.ObjectId }>([
    {
      $vectorSearch: {
        index: PRODUCT_VECTOR_INDEX,
        path: 'embedding',
        queryVector: vector,
        numCandidates: CANDIDATES * 10, // ANN breadth: more candidates means better recall, slightly slower
        limit: CANDIDATES,
        filter: filterToQuery(f),
      },
    } as PipelineStage,
    { $project: { _id: 1 } },
  ]);
  return rows.map(r => r._id.toString());
}

/** In-memory index: ids + vectors of embedded products, refreshed every few minutes. */
let memoryIndex: { ids: string[]; vectors: number[][]; loadedAt: number } | null = null;
const MEMORY_TTL_MS = 5 * 60_000;

export function resetMemoryIndex() {
  memoryIndex = null;
}

async function loadMemoryIndex() {
  if (memoryIndex && Date.now() - memoryIndex.loadedAt < MEMORY_TTL_MS) return memoryIndex;
  const docs = await Product.find({ isActive: true, 'embedding.0': { $exists: true } })
    .select('+embedding')
    .lean();
  memoryIndex = {
    ids: docs.map(d => d._id.toString()),
    vectors: docs.map(d => d.embedding as number[]),
    loadedAt: Date.now(),
  };
  return memoryIndex;
}

async function memoryVectorCandidates(vector: number[], f: RetrievalFilters): Promise<string[]> {
  const index = await loadMemoryIndex();
  if (!index.ids.length) return [];
  const scored = index.ids
    .map((id, i) => ({ id, score: cosineSimilarity(vector, index.vectors[i]) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, CANDIDATES * 4);
  // Post-filter (Atlas pre-filters inside the ANN search instead).
  const allowed = await Product.find({ _id: { $in: scored.map(s => s.id) }, ...filterToQuery(f) })
    .select('_id')
    .lean();
  const ok = new Set(allowed.map(a => a._id.toString()));
  return scored
    .filter(s => ok.has(s.id))
    .slice(0, CANDIDATES)
    .map(s => s.id);
}

// ---------------------------------------------------------------------------------------------
// Hybrid search
// ---------------------------------------------------------------------------------------------

export function reciprocalRankFusion(rankings: string[][], k = RRF_K): string[] {
  const scores = new Map<string, number>();
  for (const list of rankings) {
    list.forEach((id, rank) => scores.set(id, (scores.get(id) ?? 0) + 1 / (k + rank + 1)));
  }
  return [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

async function keywordCandidates(query: string, f: RetrievalFilters): Promise<string[]> {
  const q = ListProductsQuery.parse({
    search: query,
    category: f.category,
    gender: f.gender,
    minPrice: f.minPrice,
    maxPrice: f.maxPrice,
    limit: CANDIDATES,
  });
  const { items } = await listProducts(q);
  return items.map(i => (i as { id: string }).id);
}

export interface RetrievalResult {
  ids: string[];
  /** Which signals contributed. Shown in logs and evals, useful when explaining a recommendation. */
  sources: { vector: number; keyword: number; backend: 'atlas' | 'memory' | 'none' };
}

export async function hybridSearch(
  query: string,
  filters: RetrievalFilters,
  limit: number,
): Promise<RetrievalResult> {
  const embedder = getEmbedder();
  const [vectorIds, keywordIds] = await Promise.all([
    (async () => {
      if (!embedder) return [];
      try {
        const vector = await embedder.embed(queryText(query));
        return vectorBackend === 'atlas'
          ? atlasVectorCandidates(vector, filters)
          : memoryVectorCandidates(vector, filters);
      } catch (err) {
        // Degrade gracefully: a failed embedding call shouldn't break search.
        logger.warn({ err }, 'Vector retrieval failed, falling back to keyword only');
        return [];
      }
    })(),
    keywordCandidates(query, filters),
  ]);

  return {
    ids: reciprocalRankFusion([vectorIds, keywordIds]).slice(0, limit),
    sources: {
      vector: vectorIds.length,
      keyword: keywordIds.length,
      backend: embedder ? vectorBackend : 'none',
    },
  };
}
