import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeStore } from '@/store/store';
import { sessionStarted } from '@/store/slices/authSlice';
import { streamChat, type AssistantEvent } from './assistantClient';

const user = { id: 'u1', name: 'A', email: 'a@b.co', role: 'user' as const, addresses: [] };

/** A response body that arrives in awkward network chunks. */
function chunkedBody(chunks: string[]) {
  const enc = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) controller.enqueue(enc.encode(c));
      controller.close();
    },
  });
}

const sse = (e: AssistantEvent) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`;

async function collect(gen: AsyncGenerator<AssistantEvent>) {
  const out: AssistantEvent[] = [];
  for await (const e of gen) out.push(e);
  return out;
}

afterEach(() => vi.unstubAllGlobals());

describe('streamChat', () => {
  it('parses events split across chunks, several per chunk, and ignores heartbeats', async () => {
    const full =
      sse({ type: 'session', sessionId: 's1' }) +
      ': ping\n\n' +
      sse({ type: 'text', delta: 'Hel' }) +
      sse({ type: 'text', delta: 'lo ₹1,499' }) +
      sse({ type: 'done', usage: { inputTokens: 1, outputTokens: 2 } });
    // Cut the stream at arbitrary points, including in the middle of a multi-byte ₹.
    const bytes = new TextEncoder().encode(full);
    const cuts = [7, 30, 31, 90, bytes.length];
    const parts: Uint8Array[] = [];
    let prev = 0;
    for (const c of cuts) {
      parts.push(bytes.slice(prev, c));
      prev = c;
    }
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        parts.forEach(p => controller.enqueue(p));
        controller.close();
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () => new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }),
      ),
    );

    const store = makeStore();
    const events = await collect(streamChat({ message: 'hi' }, store, new AbortController().signal));
    expect(events.map(e => e.type)).toEqual(['session', 'text', 'text', 'done']);
    expect(
      events
        .filter(e => e.type === 'text')
        .map(e => (e as { delta: string }).delta)
        .join(''),
    ).toBe('Hello ₹1,499');
  });

  it('on 401 refreshes the access token once and retries with the new one', async () => {
    const store = makeStore();
    store.dispatch(sessionStarted({ user, accessToken: 'expired' }));
    const seen: (string | null)[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (url.endsWith('/auth/refresh')) {
          return new Response(
            JSON.stringify({
              success: true,
              data: { user, accessToken: 'fresh', accessTokenExpiresIn: 900 },
            }),
            {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            },
          );
        }
        const auth = new Headers(init?.headers).get('Authorization');
        seen.push(auth);
        return auth === 'Bearer fresh'
          ? new Response(chunkedBody([sse({ type: 'done', usage: { inputTokens: 0, outputTokens: 0 } })]), {
              status: 200,
            })
          : new Response(
              JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'expired' } }),
              { status: 401 },
            );
      }),
    );

    const events = await collect(streamChat({ message: 'hi' }, store, new AbortController().signal));
    expect(seen).toEqual(['Bearer expired', 'Bearer fresh']);
    expect(events.at(-1)?.type).toBe('done');
    expect(store.getState().auth.accessToken).toBe('fresh');
  });

  it('surfaces a 503 (assistant not configured) as a readable error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              success: false,
              error: { code: 'SERVICE_UNAVAILABLE', message: 'not configured' },
            }),
            { status: 503 },
          ),
      ),
    );
    await expect(
      collect(streamChat({ message: 'hi' }, makeStore(), new AbortController().signal)),
    ).rejects.toMatchObject({
      status: 503,
      message: 'not configured',
    });
  });
});
