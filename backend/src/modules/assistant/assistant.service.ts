import { randomUUID } from 'node:crypto';
import { env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import { ApiError } from '../../utils/ApiError.js';
import { User } from '../users/user.model.js';
import { getChatModel, ModelBusyError, QuotaExhaustedError, type ChatMessage, type ChatPart } from './llm.js';
import { buildSystemPrompt } from './prompt.js';
import { ChatSession } from './session.model.js';
import { executeTool, toolSpecs, type ToolContext, type UiEvent } from './tools.js';

const log = logger.child({ module: 'assistant' });

const HISTORY_MESSAGES = 24; // context window budget: recent turns only
const STORED_MESSAGES = 60;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Everything the client receives, in order. Each one becomes one SSE event. */
export type AssistantEvent =
  | { type: 'session'; sessionId: string }
  | { type: 'text'; delta: string }
  | { type: 'tool'; name: string; status: 'started' | 'finished' }
  | { type: 'ui'; event: UiEvent }
  | { type: 'done'; usage: { inputTokens: number; outputTokens: number } }
  | { type: 'error'; code: string; message: string };

/** Persisted message = model message + UI events, so a reloaded chat can redraw its product cards. */
type StoredMessage = ChatMessage & { ui?: UiEvent[] };

/** Tools whose results are live personal data: they can change between messages (bag edited, order shipped). */
export const PERSONAL_TOOLS = new Set(['get_my_cart', 'get_my_wishlist', 'get_my_orders']);

/**
 * Removes personal-data tool results from EARLIER turns before they reach the model.
 * Without this, the model happily re-answers "what's in my bag?" from a stale snapshot in the conversation
 * (seen in production: it repeated a bag that had since been emptied). With the data gone, it has to call
 * the tool again. Product searches are kept: catalogue results don't go stale within a conversation.
 */
export function expirePersonalData(previous: StoredMessage[]): StoredMessage[] {
  return previous.map(m => {
    if (m.role !== 'tool' || !m.parts.some(p => p.type === 'tool_result' && PERSONAL_TOOLS.has(p.name)))
      return m;
    return {
      ...m,
      parts: m.parts.map(p =>
        p.type === 'tool_result' && PERSONAL_TOOLS.has(p.name)
          ? {
              ...p,
              result: { expired: true, note: `Outdated snapshot. Call ${p.name} again for current data.` },
            }
          : p,
      ),
    };
  });
}

/**
 * Trims history to a budget without splitting a tool call from its result:
 * the window always starts at a plain user message.
 */
export function windowHistory(messages: StoredMessage[], max = HISTORY_MESSAGES): StoredMessage[] {
  let start = Math.max(0, messages.length - max);
  while (
    start < messages.length &&
    !(messages[start].role === 'user' && messages[start].parts.every(p => p.type === 'text'))
  ) {
    start++;
  }
  return messages.slice(start);
}

async function loadSession(sessionId: string | undefined, userId: string | undefined) {
  if (sessionId) {
    const existing = await ChatSession.findById(sessionId);
    if (existing) {
      const owner = existing.userId?.toString();
      if (owner && owner !== userId) throw ApiError.notFound('Conversation not found');
      if (!owner && userId) existing.userId = userId as never; // a guest logged in: adopt the conversation
      return existing;
    }
  }
  return new ChatSession({
    _id: randomUUID(),
    userId: userId ?? null,
    messages: [],
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
  });
}

export interface ChatInput {
  sessionId?: string;
  message: string;
  ctx: ToolContext;
  signal?: AbortSignal;
  emit: (event: AssistantEvent) => void;
}

export async function runChat({ sessionId, message, ctx, signal, emit }: ChatInput) {
  const model = getChatModel();
  if (!model)
    throw ApiError.serviceUnavailable('The shopping assistant is not configured (missing GEMINI_API_KEY).');

  const session = await loadSession(sessionId, ctx.userId);
  emit({ type: 'session', sessionId: session._id });

  const user = ctx.userId ? await User.findById(ctx.userId).select('name').lean() : null;
  const system = buildSystemPrompt({
    now: new Date(),
    signedIn: !!ctx.userId,
    shopperName: user?.name?.split(' ')[0],
  });

  const stored = session.messages as StoredMessage[];
  const turn: StoredMessage[] = [{ role: 'user', parts: [{ type: 'text', text: message }] }];
  const usage = { inputTokens: 0, outputTokens: 0 };
  const started = performance.now();
  const toolsUsed: string[] = [];

  try {
    for (let round = 0; round < env.ASSISTANT_MAX_TOOL_ROUNDS; round++) {
      const parts: ChatPart[] = [];
      let text = '';
      let raw: unknown;
      let usedModel: string | undefined;
      const calls: { id: string; name: string; args: Record<string, unknown> }[] = [];

      for await (const ev of model.stream({
        system,
        // Earlier turns lose their personal-data snapshots (see expirePersonalData). The current turn keeps them.
        messages: windowHistory([...expirePersonalData(stored), ...turn]),
        tools: toolSpecs,
        signal,
      })) {
        if (ev.type === 'text') {
          text += ev.delta;
          emit({ type: 'text', delta: ev.delta });
        } else if (ev.type === 'tool_call') {
          calls.push(ev);
        } else {
          raw = ev.raw;
          usedModel = ev.model;
          usage.inputTokens += ev.usage?.inputTokens ?? 0;
          usage.outputTokens += ev.usage?.outputTokens ?? 0;
        }
      }

      if (text) parts.push({ type: 'text', text });
      for (const c of calls) parts.push({ type: 'tool_call', ...c });
      const assistantMsg: StoredMessage = { role: 'assistant', parts, raw, model: usedModel };
      turn.push(assistantMsg);

      if (calls.length === 0) break; // final answer

      // Independent tool calls run in parallel. Results go back in the same order.
      const results = await Promise.all(
        calls.map(async c => {
          emit({ type: 'tool', name: c.name, status: 'started' });
          toolsUsed.push(c.name);
          try {
            const outcome = await executeTool(c.name, c.args, ctx);
            if (outcome.ui) {
              emit({ type: 'ui', event: outcome.ui });
              (assistantMsg.ui ??= []).push(outcome.ui);
            }
            return { type: 'tool_result' as const, id: c.id, name: c.name, result: outcome.result };
          } catch (err) {
            log.error({ err, tool: c.name }, 'Tool failed');
            return { type: 'tool_result' as const, id: c.id, name: c.name, result: { error: 'TOOL_FAILED' } };
          } finally {
            emit({ type: 'tool', name: c.name, status: 'finished' });
          }
        }),
      );
      turn.push({ role: 'tool', parts: results });

      if (round === env.ASSISTANT_MAX_TOOL_ROUNDS - 1) {
        // Hard cap on agent loops: bounded cost and latency, and no infinite tool ping-pong.
        const note = 'Here is what I found so far. Could you tell me a bit more so I can narrow it down?';
        emit({ type: 'text', delta: note });
        turn.push({ role: 'assistant', parts: [{ type: 'text', text: note }] });
      }
    }
  } catch (err) {
    if (signal?.aborted) {
      log.info({ sessionId: session._id }, 'Client aborted the stream');
    } else if (err instanceof QuotaExhaustedError) {
      const hours = Math.ceil(err.retryAfterMs / 3_600_000);
      log.warn({ retryAfterMs: err.retryAfterMs }, 'All assistant models are out of quota');
      emit({
        type: 'error',
        code: 'RATE_LIMITED',
        message: `Myra has reached today's free AI usage limit. Please try again in about ${hours} hour${hours === 1 ? '' : 's'}. Search and the rest of the store still work.`,
      });
    } else if (err instanceof ModelBusyError) {
      log.warn({ sessionId: session._id }, 'All assistant models are overloaded');
      emit({
        type: 'error',
        code: 'MODEL_BUSY',
        message:
          "Myra's AI service is very busy right now. Please try again in a minute. Search and the rest of the store still work.",
      });
    } else {
      log.error({ err, sessionId: session._id }, 'Assistant turn failed');
      emit({
        type: 'error',
        code: 'ASSISTANT_ERROR',
        message: 'Sorry, I had trouble answering that. Please try again.',
      });
    }
  }

  // Persist the turn (bounded) and extend the TTL. Only complete turns are kept, so history stays valid.
  const complete = turn.length > 1 && turn[turn.length - 1].role === 'assistant';
  session.messages = (complete ? [...stored, ...turn] : stored).slice(-STORED_MESSAGES);
  session.usage = {
    inputTokens: (session.usage?.inputTokens ?? 0) + usage.inputTokens,
    outputTokens: (session.usage?.outputTokens ?? 0) + usage.outputTokens,
  };
  session.expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  session.markModified('messages');
  await session.save();

  log.info(
    {
      sessionId: session._id,
      model: model.name,
      tools: toolsUsed,
      ms: Math.round(performance.now() - started),
      ...usage,
    },
    'Assistant turn',
  );
  emit({ type: 'done', usage });
}

/** Transcript for redrawing a conversation after a reload: text plus UI cards, never tool internals. */
export async function getTranscript(sessionId: string, userId: string | undefined) {
  const session = await ChatSession.findById(sessionId).lean();
  if (!session || (session.userId && session.userId.toString() !== userId))
    throw ApiError.notFound('Conversation not found');
  const messages = (session.messages as StoredMessage[])
    .filter(m => m.role !== 'tool')
    .map(m => ({
      role: m.role,
      text: m.parts
        .filter((p): p is Extract<ChatPart, { type: 'text' }> => p.type === 'text')
        .map(p => p.text)
        .join(''),
      ui: m.ui ?? [],
    }))
    .filter(m => m.text || m.ui.length);
  return { sessionId, messages };
}
