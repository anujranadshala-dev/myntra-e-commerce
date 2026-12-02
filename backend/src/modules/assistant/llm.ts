import { GoogleGenAI, type Content, type Part } from '@google/genai';
import { env } from '../../config/env.js';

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
  | { type: 'done'; raw?: unknown; usage?: { inputTokens?: number; outputTokens?: number } };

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

export function toGeminiContents(messages: ChatMessage[]): Content[] {
  return messages.map(m => {
    if (m.role === 'assistant' && Array.isArray(m.raw) && m.raw.length) {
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

export class GeminiChatModel implements ChatModel {
  readonly name: string;
  private readonly client: GoogleGenAI;

  constructor(
    apiKey: string,
    private readonly model = env.GEMINI_CHAT_MODEL,
  ) {
    this.client = new GoogleGenAI({ apiKey });
    this.name = `gemini:${model}`;
  }

  async *stream({
    system,
    messages,
    tools,
    signal,
  }: Parameters<ChatModel['stream']>[0]): AsyncIterable<ModelEvent> {
    const stream = await this.client.models.generateContentStream({
      model: this.model,
      contents: toGeminiContents(messages),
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
    yield { type: 'done', raw: rawParts, usage };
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
