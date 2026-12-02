import { Router } from 'express';
import { errorResponse, registry, successEnvelope, z } from '../../docs/openapi.js';
import { env } from '../../config/env.js';
import { optionalAuth } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/response.js';
import { Product } from '../products/product.model.js';
import { getChatModel } from './llm.js';
import { getVectorBackend } from './retrieval.js';
import { getTranscript, runChat, type AssistantEvent } from './assistant.service.js';

export const ChatBody = z
  .object({
    message: z.string().trim().min(1, 'Message is empty').max(500, 'Keep messages under 500 characters'),
    sessionId: z.uuid().optional(),
  })
  .openapi('AssistantChatRequest');
const SessionParams = z.object({ id: z.uuid() });

// LLM calls cost money: a much tighter budget than the rest of the API.
const chatLimiter = createRateLimiter({ windowMs: 5 * 60 * 1000, limit: 20 });

export const assistantRouter = Router();

/**
 * Streams the answer as Server-Sent Events over a POST response.
 * (EventSource only supports GET, so the browser reads the stream with fetch.)
 *   event: session | text | tool | ui | done | error
 */
assistantRouter.post('/chat', optionalAuth, chatLimiter, validate({ body: ChatBody }), async (req, res) => {
  // Fail fast with a normal JSON error before the stream starts.
  if (!getChatModel())
    throw ApiError.serviceUnavailable('The shopping assistant is not configured (missing GEMINI_API_KEY).');

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    // no-transform: stops the compression middleware (and proxies) from buffering the stream.
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // nginx
  });
  res.flushHeaders();

  const send = (event: AssistantEvent) => {
    if (!res.writableEnded) res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  };

  // Client closed the tab or pressed Stop: abort the upstream model call (stop paying for tokens).
  const controller = new AbortController();
  res.on('close', () => controller.abort());
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 15_000);

  try {
    const { message, sessionId } = req.body as z.infer<typeof ChatBody>;
    await runChat({
      message,
      sessionId,
      ctx: { userId: req.auth?.userId },
      signal: controller.signal,
      emit: send,
    });
  } catch (err) {
    const apiError = err instanceof ApiError ? err : null;
    send({
      type: 'error',
      code: apiError?.code ?? 'ASSISTANT_ERROR',
      message: apiError?.message ?? 'Something went wrong.',
    });
    if (!apiError) req.log.error({ err }, 'Assistant request failed');
  } finally {
    clearInterval(heartbeat);
    res.end();
  }
});

assistantRouter.get('/sessions/:id', optionalAuth, validate({ params: SessionParams }), async (req, res) => {
  sendSuccess(res, await getTranscript(String(req.params.id), req.auth?.userId));
});

assistantRouter.get('/status', async (_req, res) => {
  const model = getChatModel();
  sendSuccess(res, {
    enabled: !!model,
    model: model ? env.GEMINI_CHAT_MODEL.split(',')[0].trim() : null,
    fallbackModels: model
      ? env.GEMINI_CHAT_MODEL.split(',')
          .slice(1)
          .map(m => m.trim())
      : [],
    embeddingModel: env.GEMINI_API_KEY ? env.GEMINI_EMBEDDING_MODEL : null,
    vectorBackend: getVectorBackend(),
    embeddedProducts: await Product.countDocuments({ isActive: true, 'embedding.0': { $exists: true } }),
  });
});

// ---------- OpenAPI ----------
registry.registerPath({
  method: 'post',
  path: '/assistant/chat',
  tags: ['Assistant'],
  summary: 'Chat with the shopping assistant (Server-Sent Events stream)',
  description:
    'Optional bearer auth (guests can search; order tools need login). Response is `text/event-stream` with events: ' +
    '`session` {sessionId} · `text` {delta} · `tool` {name,status} · `ui` {event: products | add_to_cart_proposal} · `done` {usage} · `error` {code,message}. ' +
    'Rate limit: 20 messages / 5 min.',
  request: { body: { content: { 'application/json': { schema: ChatBody } } } },
  responses: {
    200: { description: 'SSE stream', content: { 'text/event-stream': { schema: z.string() } } },
    422: errorResponse('Invalid message'),
    429: errorResponse('Rate limited'),
    503: errorResponse('Assistant not configured'),
  },
});
registry.registerPath({
  method: 'get',
  path: '/assistant/sessions/{id}',
  tags: ['Assistant'],
  summary: 'Transcript of a conversation (text + product cards) for restoring the chat',
  request: { params: SessionParams },
  responses: {
    200: {
      description: 'OK',
      content: {
        'application/json': {
          schema: successEnvelope(
            z.object({
              sessionId: z.string(),
              messages: z.array(z.object({ role: z.string(), text: z.string(), ui: z.array(z.unknown()) })),
            }),
          ),
        },
      },
    },
    404: errorResponse('Not found or not yours'),
  },
});
registry.registerPath({
  method: 'get',
  path: '/assistant/status',
  tags: ['Assistant'],
  summary: 'Is the assistant configured; which model and vector backend; how many products are embedded',
  responses: { 200: { description: 'OK' } },
});
