/**
 * Gemini relay: a Vercel Function, pinned to Washington D.C. (iad1, see vercel.json), that forwards the
 * API's Gemini calls to Google.
 *
 * Why it exists: Google's Gemini API only serves requests from supported locations, and it rejects
 * calls from the API's Render region ("User location is not supported for the API use"). Moving the
 * whole API to the US would put every database query on a US ↔ Asia round trip. Instead, only Gemini
 * traffic takes this one extra hop.
 *
 *   Render API ──POST /api/gemini-relay/v1beta/models/…──▶ this function (US) ──▶ Google
 *
 * Safety: callers must send the shared secret (GEMINI_RELAY_SECRET, set on Render and Vercel), and only
 * Gemini API paths on generativelanguage.googleapis.com are forwarded, so it can't be used as an open
 * proxy. The Gemini API key is NOT stored here: the API sends it with each request and it is passed on.
 */

const UPSTREAM = 'https://generativelanguage.googleapis.com';
/** e.g. v1beta/models/gemini-3.8-flash:streamGenerateContent */
const ALLOWED_PATH = /^v1(?:beta|alpha)?\/(?:models|tunedModels)\/[\w.:-]+$/;
/** Request headers worth forwarding. Everything else (cookies, Vercel headers, the secret) is dropped. */
const FORWARD_REQUEST_HEADERS = ['content-type', 'x-goog-api-key', 'x-goog-api-client', 'accept'];
const FORWARD_RESPONSE_HEADERS = ['content-type', 'retry-after'];

/** Constant-time comparison, so response timing doesn't leak how much of the secret was right. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const json = (status: number, message: string) =>
  Response.json({ error: { code: status, message, status: 'RELAY_ERROR' } }, { status });

/**
 * The relay logic, separated from the platform entry points so it can be unit-tested with any `fetch`.
 * The Gemini path arrives in `?path=` (set by the rewrite in vercel.json); all other query parameters
 * (e.g. `alt=sse` for streaming) are forwarded unchanged.
 */
export async function relay(
  request: Request,
  secret: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  if (!secret || secret.length < 32) return json(503, 'Relay is not configured');
  if (!safeEqual(request.headers.get('x-relay-secret') ?? '', secret)) return json(401, 'Unauthorized');
  if (request.method !== 'POST' && request.method !== 'GET') return json(405, 'Method not allowed');

  const incoming = new URL(request.url);
  const path = incoming.searchParams.get('path') ?? '';
  if (!ALLOWED_PATH.test(path) || path.includes('..')) return json(400, 'Path not allowed');

  const target = new URL(`${UPSTREAM}/${path}`);
  incoming.searchParams.forEach((value, key) => {
    if (key !== 'path') target.searchParams.append(key, value);
  });

  const headers = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const upstream = await fetchImpl(target, {
    method: request.method,
    headers,
    body: request.method === 'POST' ? await request.arrayBuffer() : undefined,
    signal: request.signal,
  });

  const responseHeaders = new Headers({ 'cache-control': 'no-store' });
  for (const name of FORWARD_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  // The body is passed through as a stream, so Gemini's streamed answer reaches the API word by word.
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}

const secretFromEnv = () =>
  (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.GEMINI_RELAY_SECRET;

export function POST(request: Request) {
  return relay(request, secretFromEnv());
}

export function GET(request: Request) {
  return relay(request, secretFromEnv());
}
