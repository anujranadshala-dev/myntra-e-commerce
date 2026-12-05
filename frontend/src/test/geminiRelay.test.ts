import { describe, expect, it, vi } from 'vitest';
// Kept outside api/: every file in api/ becomes a Vercel Function, test files included.
import { relay } from '../../api/gemini-relay';

const SECRET = 's'.repeat(40);
const PATH = 'v1beta/models/gemini-3.8-flash:streamGenerateContent';

function call(
  opts: {
    secret?: string;
    path?: string;
    method?: string;
    query?: string;
    headers?: Record<string, string>;
  } = {},
) {
  const url = `https://shop.test/api/gemini-relay?path=${encodeURIComponent(opts.path ?? PATH)}${opts.query ?? ''}`;
  const method = opts.method ?? 'POST';
  return new Request(url, {
    method,
    headers: {
      'x-relay-secret': opts.secret ?? SECRET,
      'content-type': 'application/json',
      'x-goog-api-key': 'test-key',
      ...opts.headers,
    },
    body: method === 'POST' ? '{"contents":[]}' : undefined,
  });
}

const okUpstream = () =>
  vi.fn<typeof fetch>(
    async () => new Response('data: {"ok":true}\n\n', { headers: { 'content-type': 'text/event-stream' } }),
  );

describe('Gemini relay', () => {
  it('refuses to run without a configured secret (503)', async () => {
    expect((await relay(call(), undefined, okUpstream())).status).toBe(503);
    expect((await relay(call(), 'too-short', okUpstream())).status).toBe(503);
  });

  it('rejects a wrong or missing secret (401) and never calls Google', async () => {
    const upstream = okUpstream();
    expect((await relay(call({ secret: 'x'.repeat(40) }), SECRET, upstream)).status).toBe(401);
    expect((await relay(call({ secret: '' }), SECRET, upstream)).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('only forwards Gemini model paths (no open proxy)', async () => {
    const upstream = okUpstream();
    for (const path of ['', 'v1beta/files/abc', '../admin', 'v1beta/models/../../x', 'https://evil.test/x']) {
      expect((await relay(call({ path }), SECRET, upstream)).status).toBe(400);
    }
    expect(upstream).not.toHaveBeenCalled();
  });

  it('forwards to Google with the API key and query, but not the secret or cookies', async () => {
    const upstream = okUpstream();
    const res = await relay(call({ query: '&alt=sse', headers: { cookie: 'a=b' } }), SECRET, upstream);

    expect(res.status).toBe(200);
    const [target, init] = upstream.mock.calls[0]!;
    expect(String(target)).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:streamGenerateContent?alt=sse',
    );
    const sent = new Headers(init!.headers);
    expect(sent.get('x-goog-api-key')).toBe('test-key');
    expect(sent.get('x-relay-secret')).toBeNull();
    expect(sent.get('cookie')).toBeNull();
    expect(new TextDecoder().decode(init!.body as ArrayBuffer)).toBe('{"contents":[]}');
  });

  it("passes Google's status and streamed body straight through", async () => {
    const upstream = vi.fn<typeof fetch>(
      async () =>
        new Response('{"error":{"code":429}}', {
          status: 429,
          headers: { 'content-type': 'application/json', 'retry-after': '7', 'set-cookie': 'x=y' },
        }),
    );
    const res = await relay(call(), SECRET, upstream);
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('7');
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(await res.text()).toBe('{"error":{"code":429}}');
  });

  it('forwards embedding requests too', async () => {
    const upstream = okUpstream();
    const res = await relay(
      call({ path: 'v1beta/models/gemini-embedding-2:embedContent' }),
      SECRET,
      upstream,
    );
    expect(res.status).toBe(200);
  });
});
