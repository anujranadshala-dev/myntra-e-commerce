import { GoogleGenAI, type Content, type Part } from '@google/genai';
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

export function toGeminiContents(messages: ChatMessage[], currentModel?: string): Content[] {
  return messages.map(m => {
    const sameModel = !m.model || !currentModel || m.model === currentModel;
    if (m.role === 'assistant' && sameModel && Array.isArray(m.raw) && m.raw.length) {
      return { role: 'model', parts: m.raw as Part[] };
    }
    const parts: Part[] = m.parts.map(p => {
      if (p.type === 'text') return { text: p.text };
      if (p.type === 'tool_call') return { functionCall: { id: p.id, name: p.name, args: p.args } };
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

export class QuotaExhaustedError extends Error {
  constructor(readonly retryAfterMs: number) {
    super('All configured Gemini models are rate-limited');
    this.name = 'QuotaExhaustedError';
  }
}

/**
 * Gemini adapter with model fallback. GEMINI_CHAT_MODEL may list several models
 * ("best,cheaper,cheapest"). Free-tier quotas are per model, so on a 429 the next model is tried, and the
 * exhausted one is skipped (process-wide) until Google's retryDelay passes. Fallback only happens before
 * any output was streamed, so a reply never mixes two models.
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
    this.client = new GoogleGenAI({ apiKey });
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
      throw new QuotaExhaustedError(Math.max(0, soonest - Date.now()));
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
        if (!isRateLimit(err) || emitted) throw err;
        GeminiChatModel.cooldownUntil.set(model, Date.now() + retryDelayMs(err));
        logger.warn(
          { model, retryInMs: retryDelayMs(err) },
          'Gemini model rate-limited, trying the next one',
        );
        lastError = err;
      }
    }
    const soonest = Math.min(...this.models.map(m => GeminiChatModel.cooldownUntil.get(m) ?? 0));
    throw lastError && isRateLimit(lastError)
      ? new QuotaExhaustedError(Math.max(0, soonest - Date.now()))
      : lastError;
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
