import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createProduct, createUser } from '../../test/helpers.js';
import { Order } from '../orders/order.model.js';
import { Cart } from '../cart/cart.model.js';
import { Product } from '../products/product.model.js';
import {
  setChatModelForTests,
  toGeminiContents,
  FOREIGN_THOUGHT_SIGNATURE,
  type ChatMessage,
  type ChatModel,
  type ModelEvent,
} from './llm.js';
import { setEmbedderForTests, productDocumentText, type Embedder } from './embeddings.js';
import { hybridSearch, reciprocalRankFusion, resetMemoryIndex } from './retrieval.js';
import { executeTool, toolSpecs } from './tools.js';
import { windowHistory } from './assistant.service.js';

const app = createApp();

// ---------------------------------------------------------------------------------------------
// Test doubles (no network)
// ---------------------------------------------------------------------------------------------

/** Plays back one scripted turn per model call and records what the model was sent. */
class ScriptedModel implements ChatModel {
  readonly name = 'scripted';
  seen: ChatMessage[][] = [];
  constructor(private readonly turns: ((history: ChatMessage[]) => ModelEvent[])[]) {}
  async *stream({ messages }: Parameters<ChatModel['stream']>[0]): AsyncIterable<ModelEvent> {
    this.seen.push(messages);
    const script = this.turns[Math.min(this.seen.length - 1, this.turns.length - 1)];
    for (const ev of script(messages)) yield ev;
  }
}

/** Deterministic "semantic" embedding: hashed bag of words. Shared words give high cosine similarity. */
const fakeEmbedder: Embedder = {
  model: 'fake',
  dimensions: 64,
  async embed(text: string) {
    const v = new Array(64).fill(0);
    for (const w of text.toLowerCase().match(/[a-z]{3,}/g) ?? []) {
      let h = 0;
      for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) % 64;
      v[h] += 1;
    }
    return v;
  },
};

/** Parses an SSE body into [{ event, data }]. */
function parseSse(body: string) {
  return body
    .split('\n\n')
    .map(block => {
      const event = /^event: (.+)$/m.exec(block)?.[1];
      const data = /^data: (.+)$/m.exec(block)?.[1];
      return event && data ? { event, data: JSON.parse(data) } : null;
    })
    .filter((e): e is { event: string; data: Record<string, unknown> } => !!e);
}

const chat = (body: object, auth?: string) => {
  const req = request(app).post('/api/v1/assistant/chat');
  if (auth) req.set('Authorization', auth);
  return req
    .send(body)
    .buffer(true)
    .parse((res, cb) => {
      let data = '';
      res.on('data', chunk => (data += chunk));
      res.on('end', () => cb(null, data));
    });
};

type Ctx = Awaited<ReturnType<typeof createUser>>;
let seller: Ctx;
let linenShirt: Awaited<ReturnType<typeof createProduct>>;

beforeAll(async () => {
  seller = await createUser('seller');
  linenShirt = await createProduct(seller.user.id, {
    title: 'Linen Beach Shirt',
    brand: 'Zylo',
    description: 'Breezy linen shirt for summer beach weddings',
    price: 1499,
    originalPrice: 2999,
    sizes: ['M', 'L'],
    stock: 5,
  });
  await createProduct(seller.user.id, {
    title: 'Wool Winter Coat',
    brand: 'Zylo',
    description: 'Heavy wool coat for snow',
    price: 5999,
    originalPrice: 7999,
  });
});

afterEach(() => setChatModelForTests(undefined));
afterAll(() => {
  setEmbedderForTests(undefined);
  setChatModelForTests(undefined);
});

// ---------------------------------------------------------------------------------------------

describe('tool definitions', () => {
  it('every tool has a JSON Schema generated from its Zod schema', () => {
    const names = toolSpecs.map(t => t.name);
    expect(new Set(names).size).toBe(names.length);
    const search = toolSpecs.find(t => t.name === 'search_products')!;
    expect(search.parameters).toMatchObject({ type: 'object', required: ['query'] });
    expect(Object.keys(search.parameters.properties as object)).toEqual(
      expect.arrayContaining(['query', 'category', 'max_price', 'sort']),
    );
    expect(search.parameters).not.toHaveProperty('$schema');
  });
});

describe('tool execution guardrails', () => {
  it('model arguments are validated (bad args become an error the model can fix, not an exception)', async () => {
    const out = await executeTool('search_products', { query: 'x', max_price: 'cheap' }, {});
    expect(out.result).toMatchObject({ error: 'INVALID_ARGUMENTS' });
    expect(await executeTool('drop_database', {}, {})).toMatchObject({ result: { error: 'UNKNOWN_TOOL' } });
  });

  it('auth-only tools refuse guests', async () => {
    expect((await executeTool('get_my_orders', {}, {})).result).toMatchObject({ error: 'LOGIN_REQUIRED' });
  });

  it("get_my_orders only ever returns the session user's orders (identity never comes from the model)", async () => {
    const [alice, bob] = await Promise.all([createUser('user'), createUser('user')]);
    const base = {
      items: [
        {
          productId: linenShirt._id,
          title: 'Linen Beach Shirt',
          brand: 'Zylo',
          size: 'M',
          price: 1499,
          originalPrice: 2999,
          quantity: 1,
        },
      ],
      shippingAddress: {
        name: 'A',
        mobile: '9876543210',
        pincode: '560001',
        address: 'x',
        city: 'B',
        state: 'K',
      },
      pricing: { totalMRP: 2999, discountOnMRP: 1500, subtotal: 1499, totalAmount: 1499 },
      payment: { method: 'COD' as const, status: 'PENDING' as const },
      status: 'SHIPPED' as const,
      estimatedDeliveryDate: new Date(),
    };
    await Order.create([
      { ...base, orderNumber: `MYN-ALICE-${Date.now()}`, userId: alice.user._id },
      { ...base, orderNumber: `MYN-BOB-${Date.now()}`, userId: bob.user._id },
    ]);
    const out = (await executeTool('get_my_orders', {}, { userId: alice.user.id })).result as {
      orders: { order_number: string; status: string }[];
    };
    expect(out.orders).toHaveLength(1);
    expect(out.orders[0].order_number).toMatch(/ALICE/);
    expect(out.orders[0].status).toBe('shipped');
  });

  it('prepare_add_to_cart validates size/stock and only proposes (never mutates the cart)', async () => {
    const shopper = await createUser('user');
    const badSize = await executeTool(
      'prepare_add_to_cart',
      { product_id: linenShirt.id, size: 'XXL' },
      { userId: shopper.user.id },
    );
    expect(badSize.result).toMatchObject({ error: 'SIZE_UNAVAILABLE', available_sizes: ['M', 'L'] });

    const ok = await executeTool(
      'prepare_add_to_cart',
      { product_id: linenShirt.id, size: 'M' },
      { userId: shopper.user.id },
    );
    expect(ok.result).toMatchObject({ status: 'AWAITING_SHOPPER_CONFIRMATION' });
    expect(ok.ui).toMatchObject({
      type: 'add_to_cart_proposal',
      size: 'M',
      quantity: 1,
      product: { id: linenShirt.id },
    });
    expect(await Cart.findOne({ userId: shopper.user._id })).toBeNull();
  });
});

describe('hybrid retrieval', () => {
  it('reciprocal rank fusion rewards items ranked well by both signals', () => {
    expect(
      reciprocalRankFusion([
        ['a', 'b', 'c'],
        ['b', 'c', 'a'],
      ])[0],
    ).toBe('b');
    expect(reciprocalRankFusion([['x'], []])).toEqual(['x']);
  });

  it('finds products by meaning through embeddings (in-memory vector backend) and respects filters', async () => {
    setEmbedderForTests(fakeEmbedder);
    for (const p of await Product.find({ brand: 'Zylo' })) {
      await Product.updateOne(
        { _id: p._id },
        { embedding: await fakeEmbedder.embed(productDocumentText(p)) },
      );
    }
    resetMemoryIndex();

    // No shared keyword "linen"/"shirt": vector similarity has to do the work.
    const r = await hybridSearch('summer beach wedding outfit', {}, 5);
    expect(r.sources.vector).toBeGreaterThan(0);
    expect(r.ids[0]).toBe(linenShirt.id);

    const cheap = await hybridSearch('summer beach wedding outfit', { maxPrice: 1000 }, 5);
    expect(cheap.ids).not.toContain(linenShirt.id);
    setEmbedderForTests(null);
  });

  it('degrades to keyword-only search without embeddings', async () => {
    setEmbedderForTests(null);
    const r = await hybridSearch('Linen Beach Shirt', {}, 5);
    expect(r.sources).toMatchObject({ vector: 0, backend: 'none' });
    expect(r.ids).toContain(linenShirt.id);
  });
});

describe('conversation plumbing', () => {
  it('history window never starts with an orphaned tool result', () => {
    const msgs: ChatMessage[] = [
      { role: 'user', parts: [{ type: 'text', text: 'hi' }] },
      { role: 'assistant', parts: [{ type: 'tool_call', id: '1', name: 'x', args: {} }] },
      { role: 'tool', parts: [{ type: 'tool_result', id: '1', name: 'x', result: {} }] },
      { role: 'assistant', parts: [{ type: 'text', text: 'done' }] },
      { role: 'user', parts: [{ type: 'text', text: 'next' }] },
    ];
    const w = windowHistory(msgs, 3);
    expect(w[0]).toMatchObject({ role: 'user', parts: [{ text: 'next' }] });
  });

  it('Gemini mapping replays raw model parts verbatim (thought signatures) and sends tool results as functionResponse', () => {
    const raw = [
      {
        functionCall: { id: 'c1', name: 'search_products', args: { query: 'x' } },
        thoughtSignature: 'sig==',
      },
    ];
    const contents = toGeminiContents([
      { role: 'user', parts: [{ type: 'text', text: 'shoes' }] },
      {
        role: 'assistant',
        parts: [{ type: 'tool_call', id: 'c1', name: 'search_products', args: { query: 'x' } }],
        raw,
      },
      {
        role: 'tool',
        parts: [{ type: 'tool_result', id: 'c1', name: 'search_products', result: { count: 0 } }],
      },
    ]);
    expect(contents[1]).toEqual({ role: 'model', parts: raw });
    expect(contents[2]).toEqual({
      role: 'user',
      parts: [
        { functionResponse: { id: 'c1', name: 'search_products', response: { result: { count: 0 } } } },
      ],
    });
  });

  it("after a mid-answer model switch, another model's tool calls carry Google's placeholder signature", () => {
    // gemini-3.8-flash ran out of quota after calling a tool; gemini-3.5-flash-lite continues the answer.
    // Its real signature only works for the model that made it, so the placeholder is sent instead
    // (without it Gemini 3 answers 400 "Function call is missing a thought_signature").
    const contents = toGeminiContents(
      [
        { role: 'user', parts: [{ type: 'text', text: 'shoes' }] },
        {
          role: 'assistant',
          parts: [{ type: 'tool_call', id: 'c1', name: 'search_products', args: { query: 'x' } }],
          raw: [{ functionCall: { id: 'c1', name: 'search_products' }, thoughtSignature: 'sig==' }],
          model: 'gemini-3.8-flash',
        },
      ],
      'gemini-3.5-flash-lite',
    );
    expect(contents[1]).toEqual({
      role: 'model',
      parts: [
        {
          functionCall: { id: 'c1', name: 'search_products', args: { query: 'x' } },
          thoughtSignature: FOREIGN_THOUGHT_SIGNATURE,
        },
      ],
    });
  });
});

describe('POST /assistant/chat (SSE)', () => {
  it('503 when no model is configured', async () => {
    setChatModelForTests(null);
    const res = await request(app).post('/api/v1/assistant/chat').send({ message: 'hi' }).expect(503);
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('validates the message', async () => {
    setChatModelForTests(new ScriptedModel([() => [{ type: 'done' }]]));
    await request(app)
      .post('/api/v1/assistant/chat')
      .send({ message: 'x'.repeat(501) })
      .expect(422);
    await request(app).post('/api/v1/assistant/chat').send({ message: '   ' }).expect(422);
  });

  it('runs the agent loop: tool call → product cards → streamed answer → done; memory persists across turns', async () => {
    const model = new ScriptedModel([
      () => [
        {
          type: 'tool_call',
          id: 'c1',
          name: 'search_products',
          args: { query: 'Linen Beach Shirt', max_price: 2000 },
        },
        { type: 'done', usage: { inputTokens: 100, outputTokens: 10 } },
      ],
      () => [
        { type: 'text', delta: 'I found a linen shirt ' },
        { type: 'text', delta: 'for ₹1,499.' },
        { type: 'done', usage: { inputTokens: 150, outputTokens: 12 } },
      ],
      () => [{ type: 'text', delta: 'Sure!' }, { type: 'done' }],
    ]);
    setChatModelForTests(model);

    const res = await chat({ message: 'linen shirt under 2000' }).expect(200);
    expect(res.headers['content-type']).toMatch(/text\/event-stream/);
    const events = parseSse(res.body as string);
    const kinds = events.map(e => e.event);
    expect(kinds[0]).toBe('session');
    expect(kinds).toEqual(expect.arrayContaining(['tool', 'ui', 'text', 'done']));
    expect(kinds.at(-1)).toBe('done');

    const ui = events.find(e => e.event === 'ui')!.data.event as {
      type: string;
      products: { title: string }[];
    };
    expect(ui.type).toBe('products');
    expect(ui.products[0].title).toBe('Linen Beach Shirt');
    expect(
      events
        .filter(e => e.event === 'text')
        .map(e => e.data.delta)
        .join(''),
    ).toBe('I found a linen shirt for ₹1,499.');
    expect(events.find(e => e.event === 'done')!.data.usage).toEqual({ inputTokens: 250, outputTokens: 22 });

    // Second turn reuses the session: the model receives the previous exchange.
    const sessionId = events[0].data.sessionId as string;
    await chat({ message: 'thanks', sessionId }).expect(200);
    const history = model.seen.at(-1)!;
    expect(history[0]).toMatchObject({ role: 'user', parts: [{ text: 'linen shirt under 2000' }] });
    expect(history.some(m => m.role === 'tool')).toBe(true);

    // Transcript for reloads: text + cards, no tool internals.
    const t = await request(app).get(`/api/v1/assistant/sessions/${sessionId}`).expect(200);
    expect(t.body.data.messages.map((m: { role: string }) => m.role)).toEqual([
      'user',
      'assistant',
      'assistant',
      'user',
      'assistant',
    ]);
    expect(t.body.data.messages[1].ui[0].type).toBe('products');
  });

  it("a signed-in user's conversation can't be read or continued by someone else", async () => {
    setChatModelForTests(new ScriptedModel([() => [{ type: 'text', delta: 'hello' }, { type: 'done' }]]));
    const [owner, intruder] = await Promise.all([createUser('user'), createUser('user')]);
    const first = parseSse((await chat({ message: 'hi' }, owner.auth)).body as string);
    const sessionId = first[0].data.sessionId as string;

    await request(app)
      .get(`/api/v1/assistant/sessions/${sessionId}`)
      .set('Authorization', intruder.auth)
      .expect(404);
    const hijack = parseSse(
      (await chat({ message: 'show my orders', sessionId }, intruder.auth)).body as string,
    );
    expect(hijack.find(e => e.event === 'error')!.data.code).toBe('NOT_FOUND');
  });

  it('caps the agent loop at ASSISTANT_MAX_TOOL_ROUNDS (bounded cost, no infinite tool ping-pong)', async () => {
    const looping = new ScriptedModel([
      () => [
        { type: 'tool_call', id: `c${Math.random()}`, name: 'get_store_info', args: { topic: 'returns' } },
        { type: 'done' },
      ],
    ]);
    setChatModelForTests(looping);
    const events = parseSse((await chat({ message: 'loop forever' })).body as string);
    expect(looping.seen.length).toBe(4); // default max rounds
    expect(
      events
        .filter(e => e.event === 'text')
        .map(e => e.data.delta)
        .join(''),
    ).toMatch(/tell me a bit more/);
    expect(events.at(-1)!.event).toBe('done');
  });

  it('a model failure becomes a friendly error event, not a crash', async () => {
    setChatModelForTests({
      name: 'broken',
      // eslint-disable-next-line require-yield
      async *stream() {
        throw new Error('upstream 500');
      },
    });
    const events = parseSse((await chat({ message: 'hi' })).body as string);
    expect(events.find(e => e.event === 'error')!.data).toMatchObject({ code: 'ASSISTANT_ERROR' });
    expect(events.at(-1)!.event).toBe('done');
  });

  it('reports status', async () => {
    setChatModelForTests(null);
    const res = await request(app).get('/api/v1/assistant/status').expect(200);
    expect(res.body.data).toMatchObject({ enabled: false });
    expect(typeof res.body.data.embeddedProducts).toBe('number');
  });
});
