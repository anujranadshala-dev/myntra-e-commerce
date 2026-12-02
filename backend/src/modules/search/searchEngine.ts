import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import { PRODUCT_SEARCH_INDEX } from './atlasSearch.js';

export type SearchEngine = 'atlas' | 'native';

let engine: SearchEngine = 'native';

export const getSearchEngine = () => engine;

/** Tests and scripts can force an engine. */
export const setSearchEngine = (value: SearchEngine) => {
  engine = value;
};

/**
 * Picks the search engine at startup:
 *  - SEARCH_ENGINE=atlas / native → forced
 *  - SEARCH_ENGINE=auto (default)  → 'atlas' if the products_search index exists and is queryable, otherwise
 *    'native' (text index + regex). Local MongoDB has no Atlas Search, so dev and CI fall back automatically.
 */
export async function detectSearchEngine(): Promise<SearchEngine> {
  if (env.SEARCH_ENGINE !== 'auto') {
    engine = env.SEARCH_ENGINE;
  } else {
    try {
      const indexes = await mongoose.connection
        .collection('products')
        .listSearchIndexes(PRODUCT_SEARCH_INDEX)
        .toArray();
      engine = indexes.some(i => (i as { queryable?: boolean }).queryable === true) ? 'atlas' : 'native';
    } catch {
      // "Atlas Search is not available" on a plain mongod.
      engine = 'native';
    }
  }
  logger.info({ engine }, `Product search engine: ${engine}`);
  return engine;
}
