import { GoogleGenAI, type Content, type Part } from '@google/genai';
import { geminiHttpOptions } from './geminiHttp.js';
import { env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';

/*
 * Provider-agnostic chat interface. The orchestrator only knows these types, so switching to another
 * LLM (Claude, OpenAI) means writing one adapter. Tests plug in a scripted model with no network access.
 */

export type ChatPart =
  | { type: 'text'; text: string }
  | { type: 'tool_call'; id: string; name: string; args: Record<string, unknown> }
  | { type: 'tool_result'; id: string; name: string; result: unknown };

export interface ChatMessage {
  role: 'user' | 'assistant' | 'tool';
  parts: ChatPart[];
  /**
   * The provider's raw parts for an assistant turn, replayed verbatim. Gemini 3 attaches "thought signatures"
   * to function-call parts and rejects follow-up requests that don't send them back unchanged.
   */
  raw?: unknown;
  /** Which model produced `raw`. Signatures are only replayed to the same model. */
  model?: string;
}

export interface ToolSpec {
  name: string;
  description: string;
  /** JSON Schema for the arguments (generated from the tool's Zod schema). */
  parameters: Record<string, unknown>;
}

export type ModelEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_call'; id: string; name: string; args: Record<string, unknown> }
  | { type: 'done'; raw?: unknown; model?: string; usage?: { inputTokens?: number; outputTokens?: number } };

export interface ChatModel {
  readonly name: string;
  stream(input: {
    system: string;
    messages: ChatMessage[];
    tools: ToolSpec[];
    signal?: AbortSignal;
  }): AsyncIterable<ModelEvent>;
}

// ---------------------------------------------------------------------------------------------
// Gemini adapter
// ---------------------------------------------------------------------------------------------

/** Google's documented placeholder for function calls whose real signature isn't available. */
export const FOREIGN_THOUGHT_SIGNATURE = 'skip_thought_signature_validator';

export function toGeminiContents(messages: ChatMessage[], currentModel?: string): Content[] {
  return messages.map(m => {
    const sameModel = !m.model || !currentModel || m.model === currentModel;
    if (m.role === 'assistant' && sameModel && Array.isArray(m.raw) && m.raw.length) {
      return { role: 'model', parts: m.raw as Part[] };
    }
    const parts: Part[] = m.parts.map(p => {
      if (p.type === 'text') return { text: p.text };
      if (p.type === 'tool_call') {
        // This call is replayed WITHOUT the original model's raw parts (another model made it, e.g. after
        // a quota fallback mid-answer). Gemini 3 rejects function calls without a thought signature, and
        // Google documents this placeholder for history that comes from a different model.
        return {
          functionCall: { id: p.id, name: p.name, args: p.args },
          thoughtSignature: FOREIGN_THOUGHT_SIGNATURE,
        };
      }
      return { functionResponse: { id: p.id, name: p.name, response: { result: p.result } } };
    });
    // Function results go back in a "user" turn in the Gemini API.
    return { role: m.role === 'assistant' ? 'model' : 'user', parts };
  });
}

/** Parses Google's RetryInfo ("retryDelay": "15356s") so an exhausted model is skipped until its quota resets. */
export function retryDelayMs(err: unknown): number {
  const m = /retryDelay\\?"?\s*:\s*\\?"(\d+(?:\.\d+)?)s/.exec(String((err as Error)?.message ?? ''));
  return m ? Math.ceil(Number(m[1]) * 1000) : 60_000;
}

const isRateLimit = (err: unknown) => (err as { status?: number })?.status === 429;

/** Google-side overload or outage ("This model is currently experiencing high demand") or a timed-out call. */
const isTransient = (err: unknown) => {
  const status = (err as { status?: number })?.status;
  if (status && [500, 502, 503, 504].includes(status)) return true;
  const name = (err as Error)?.name;
  return name === 'TimeoutError' || /timed? ?out/i.test(String((err as Error)?.message ?? ''));
};
/** How long an overloaded model is skipped. Spikes are short, so this is seconds, not hours. */
export const BUSY_COOLDOWN_MS = 30_000;

export class ModelBusyError extends Error {
  constructor() {
    super('All configured Gemini models are overloaded');
    this.name = 'ModelBusyError';
  }
}

export class QuotaExhaustedError extends Error {
  constructor(readonly retryAfterMs: number) {
    super('All configured Gemini models are rate-limited');
    this.name = 'QuotaExhaustedError';
  }
}

/**
 * Gemini adapter with model fallback. GEMINI_CHAT_MODEL may list several models
 * ("best,cheaper,cheapest"). Free-tier quotas are per model, so on a 429 the next model is tried, and the
 * exhausted one is skipped (process-wide) until Google's retryDelay passes. Overload (5xx) and timeouts also
 * move on to the next model, with a short cooldown. Fallback only happens before any output was streamed,
 * so a reply never mixes two models.
 */
export class GeminiChatModel implements ChatModel {
  readonly name: string;
  private readonly client: GoogleGenAI;
  static cooldownUntil = new Map<string, number>();

  constructor(
    apiKey: string,
    private readonly models = env.GEMINI_CHAT_MODEL.split(',')
      .map(m => m.trim())
      .filter(Boolean),
  ) {
    this.client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        ...geminiHttpOptions(),
        // Never wait minutes on one model: give up and let the fallback chain try the next.
        timeout: 60_000,
        // The SDK would retry 5 times with up to 60s backoff, including 429s (wasting quota). One quick retry
        // for a momentary 5xx; anything more is handled by switching models.
        retryOptions: { attempts: 2, initialDelay: 1, maxDelay: 2, httpStatusCodes: [500, 502, 503, 504] },
      },
    });
    this.name = `gemini:${this.models.join('|')}`;
  }

  private available() {
    const now = Date.now();
    const ready = this.models.filter(m => (GeminiChatModel.cooldownUntil.get(m) ?? 0) <= now);
    return ready;
  }

  async *stream(input: Parameters<ChatModel['stream']>[0]): AsyncIterable<ModelEvent> {
    const candidates = this.available();
    if (candidates.length === 0) {
      const soonest = Math.min(...this.models.map(m => GeminiChatModel.cooldownUntil.get(m) ?? 0));
      const waitMs = Math.max(0, soonest - Date.now());
      // A short wait means the models are only overloaded, not out of daily quota.
      throw waitMs <= BUSY_COOLDOWN_MS ? new ModelBusyError() : new QuotaExhaustedError(waitMs);
    }

    let lastError: unknown;
    for (const model of candidates) {
      let emitted = false;
      try {
        for await (const ev of this.streamWith(model, input)) {
          emitted = true;
          yield ev;
        }
        return;
      } catch (err) {
        if (emitted || input.signal?.aborted || !(isRateLimit(err) || isTransient(err))) throw err;
        const cooldown = isRateLimit(err) ? retryDelayMs(err) : BUSY_COOLDOWN_MS;
        GeminiChatModel.cooldownUntil.set(model, Date.now() + cooldown);
        logger.warn(
          { model, status: (err as { status?: number }).status, retryInMs: cooldown },
          isRateLimit(err)
            ? 'Gemini model rate-limited, trying the next one'
            : 'Gemini model busy, trying the next one',
        );
        lastError = err;
      }
    }
    const soonest = Math.min(...this.models.map(m => GeminiChatModel.cooldownUntil.get(m) ?? 0));
    if (isRateLimit(lastError)) throw new QuotaExhaustedError(Math.max(0, soonest - Date.now()));
    if (isTransient(lastError)) throw new ModelBusyError();
    throw lastError;
  }

  protected async *streamWith(
    model: string,
    { system, messages, tools, signal }: Parameters<ChatModel['stream']>[0],
  ): AsyncIterable<ModelEvent> {
    const stream = await this.client.models.generateContentStream({
      model,
      contents: toGeminiContents(messages, model),
      config: {
        systemInstruction: system,
        tools: [
          {
            functionDeclarations: tools.map(t => ({
              name: t.name,
              description: t.description,
              parametersJsonSchema: t.parameters,
            })),
          },
        ],
        temperature: 0.3,
        maxOutputTokens: 1024,
        abortSignal: signal,
      },
    });

    const rawParts: Part[] = [];
    let usage: { inputTokens?: number; outputTokens?: number } | undefined;
    let callIndex = 0;

    for await (const chunk of stream) {
      const parts = chunk.candidates?.[0]?.content?.parts ?? [];
      for (const part of parts) {
        rawParts.push(part);
        if (part.text && !part.thought) yield { type: 'text', delta: part.text };
        if (part.functionCall?.name) {
          yield {
            type: 'tool_call',
            // Gemini 3 always sends an id. Older models may not, so fall back to a positional one.
            id: part.functionCall.id ?? `call_${callIndex}`,
            name: part.functionCall.name,
            args: part.functionCall.args ?? {},
          };
          callIndex++;
        }
      }
      if (chunk.usageMetadata) {
        usage = {
          inputTokens: chunk.usageMetadata.promptTokenCount,
          outputTokens: chunk.usageMetadata.candidatesTokenCount,
        };
      }
    }
    yield { type: 'done', raw: rawParts, model, usage };
  }
}

// ---------------------------------------------------------------------------------------------
// Wiring (overridable in tests)
// ---------------------------------------------------------------------------------------------

let override: ChatModel | null | undefined;

/** null = assistant not configured (no API key). */
export function getChatModel(): ChatModel | null {
  if (override !== undefined) return override;
  return env.GEMINI_API_KEY ? new GeminiChatModel(env.GEMINI_API_KEY) : null;
}

export function setChatModelForTests(model: ChatModel | null | undefined) {
  override = model;
}
