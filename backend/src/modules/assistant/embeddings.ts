import { createHash } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { geminiHttpOptions } from './geminiHttp.js';
import { env } from '../../config/env.js';

/**
 * Text embeddings for semantic product search.
 *
 * gemini-embedding-2 doesn't use a `taskType` field. The task goes in the text itself:
 * queries look like "task: search result | query: …" and documents like "title: … | text: …".
 * Asymmetric prefixes like these improve retrieval quality.
 */
export interface Embedder {
  readonly model: string;
  readonly dimensions: number;
  embed(text: string): Promise<number[]>;
}

export interface EmbeddableProduct {
  title: string;
  brand: string;
  category: string;
  gender?: string | null;
  subCategory?: string | null;
  tags?: string[];
  description?: string | null;
}

/** What we embed for a product: everything that describes it, nothing volatile (price and stock change often). */
export function productDocumentText(p: EmbeddableProduct): string {
  const details = [
    p.brand,
    [p.gender, p.category, p.subCategory].filter(Boolean).join(' › '),
    p.tags?.length ? `Tags: ${p.tags.join(', ')}` : '',
    (p.description ?? '').slice(0, 600),
  ]
    .filter(Boolean)
    .join('. ');
  return `title: ${p.title} | text: ${details}`;
}

export const queryText = (q: string) => `task: search result | query: ${q}`;

/** Re-embed only when the embedded text, model or dimension changes. */
export const embeddingHash = (text: string, model: string, dims: number) =>
  createHash('sha1').update(`${model}|${dims}|${text}`).digest('hex');

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export class GeminiEmbedder implements Embedder {
  private readonly client: GoogleGenAI;
  constructor(
    apiKey: string,
    readonly model = env.GEMINI_EMBEDDING_MODEL,
    readonly dimensions = env.EMBEDDING_DIMENSIONS,
  ) {
    this.client = new GoogleGenAI({ apiKey, httpOptions: geminiHttpOptions() });
  }

  async embed(text: string): Promise<number[]> {
    // One call per text: gemini-embedding-2 merges multiple inputs into a single embedding.
    const res = await this.client.models.embedContent({
      model: this.model,
      contents: text,
      config: { outputDimensionality: this.dimensions },
    });
    const values = res.embeddings?.[0]?.values;
    if (!values?.length) throw new Error('Empty embedding response');
    return values;
  }
}

let override: Embedder | null | undefined;

export function getEmbedder(): Embedder | null {
  if (override !== undefined) return override;
  return env.GEMINI_API_KEY ? new GeminiEmbedder(env.GEMINI_API_KEY) : null;
}

export function setEmbedderForTests(e: Embedder | null | undefined) {
  override = e;
}
