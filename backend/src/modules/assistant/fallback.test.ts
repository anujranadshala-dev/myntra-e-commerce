import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import {
  GeminiChatModel,
  QuotaExhaustedError,
  retryDelayMs,
  setChatModelForTests,
  type ModelEvent,
} from './llm.js';

/** Simulates Google's 429 error: the message embeds JSON with a RetryInfo retryDelay. */
const rateLimited = (seconds: number) =>
  Object.assign(
    new Error(
      `{"error":{"message":"{\\n  \\"error\\": {\\n    \\"code\\": 429,\\n    \\"details\\": [{\\"@type\\": \\"type.googleapis.com/google.rpc.RetryInfo\\", \\"retryDelay\\": \\"${seconds}s\\"}]}}"}}`,
    ),
    { status: 429 },
  );

/** GeminiChatModel with the network call replaced by a per-model script. */
class FakeGemini extends GeminiChatModel {
  calls: string[] = [];
  constructor(
    models: string[],
    private readonly behaviour: Record<string, 'ok' | number>,
  ) {
    super('fake-key', models);
  }
  protected override async *streamWith(model: string): AsyncIterable<ModelEvent> {
    this.calls.push(model);
    const b = this.behaviour[model];
    if (typeof b === 'number') throw rateLimited(b);
    yield { type: 'text', delta: `hi from ${model}` };
    yield { type: 'done', model };
  }
}

const drain = async (m: GeminiChatModel) => {
  const out: ModelEvent[] = [];
  for await (const ev of m.stream({ system: '', messages: [], tools: [] })) out.push(ev);
  return out;
};

afterEach(() => {
  GeminiChatModel.cooldownUntil.clear();
  setChatModelForTests(undefined);
});

describe('Gemini model fallback', () => {
  it("parses Google's retryDelay from the error", () => {
    expect(retryDelayMs(rateLimited(15356))).toBe(15_356_000);
    expect(retryDelayMs(new Error('no info'))).toBe(60_000);
  });

  it('falls back to the next model on 429 and skips the exhausted one afterwards', async () => {
    const m = new FakeGemini(['big', 'lite'], { big: 3600, lite: 'ok' });
    const first = await drain(m);
    expect(first.at(-1)).toMatchObject({ type: 'done', model: 'lite' });
    expect(m.calls).toEqual(['big', 'lite']);

    await drain(m); // "big" is cooling down: no wasted round trip
    expect(m.calls).toEqual(['big', 'lite', 'lite']);
  });

  it('throws QuotaExhaustedError (with the soonest reset) when every model is limited', async () => {
    const m = new FakeGemini(['a', 'b'], { a: 7200, b: 3600 });
    const err = await drain(m).catch(e => e);
    expect(err).toBeInstanceOf(QuotaExhaustedError);
    expect((err as QuotaExhaustedError).retryAfterMs).toBeGreaterThan(3_500_000);
    expect((err as QuotaExhaustedError).retryAfterMs).toBeLessThanOrEqual(3_600_000);
  });

  it('the chat endpoint turns quota exhaustion into a clear RATE_LIMITED event', async () => {
    setChatModelForTests(new FakeGemini(['a'], { a: 7200 }));
    const res = await request(createApp())
      .post('/api/v1/assistant/chat')
      .send({ message: 'hi' })
      .buffer(true)
      .parse((r, cb) => {
        let d = '';
        r.on('data', c => (d += c));
        r.on('end', () => cb(null, d));
      });
    const body = res.body as string;
    expect(body).toContain('"code":"RATE_LIMITED"');
    expect(body).toMatch(/try again in about 2 hours/);
  });
});
