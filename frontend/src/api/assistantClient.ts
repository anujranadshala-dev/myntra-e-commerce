import type { AppDispatch, RootState } from '@/store/store';
import { authApi } from './authApi';
import { baseApi, unwrap } from './baseApi';
import { sessionEnded, sessionStarted } from '@/store/slices/authSlice';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

export interface ProductCardData {
  id: string;
  slug: string;
  title: string;
  brand: string;
  price: number;
  originalPrice: number;
  discountPercentage: number;
  rating: number;
  image?: string;
  sizes: string[];
  inStock: boolean;
}

export type AssistantUi =
  | { type: 'products'; title?: string; products: ProductCardData[] }
  | { type: 'add_to_cart_proposal'; product: ProductCardData; size: string; quantity: number };

export type AssistantEvent =
  | { type: 'session'; sessionId: string }
  | { type: 'text'; delta: string }
  | { type: 'tool'; name: string; status: 'started' | 'finished' }
  | { type: 'ui'; event: AssistantUi }
  | { type: 'done'; usage: { inputTokens: number; outputTokens: number } }
  | { type: 'error'; code: string; message: string };

export class AssistantHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Incremental SSE parser: events can arrive split across network chunks, or several in one chunk. */
async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<AssistantEvent> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    let boundary: number;
    while ((boundary = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data = block
        .split('\n')
        .filter(l => l.startsWith('data: '))
        .map(l => l.slice(6))
        .join('\n');
      if (data) yield JSON.parse(data) as AssistantEvent; // ": ping" heartbeats have no data line
    }
  }
}

/**
 * POSTs a message and yields streamed events. EventSource can't POST or send an auth header,
 * so this reads the stream with fetch. On a 401 it refreshes the access token once and retries.
 */
export async function* streamChat(
  input: { message: string; sessionId?: string },
  store: { getState: () => RootState; dispatch: AppDispatch },
  signal: AbortSignal,
): AsyncGenerator<AssistantEvent> {
  const send = () =>
    fetch(`${API_BASE_URL}/assistant/chat`, {
      method: 'POST',
      credentials: 'include',
      signal,
      headers: {
        'Content-Type': 'application/json',
        ...(store.getState().auth.accessToken
          ? { Authorization: `Bearer ${store.getState().auth.accessToken}` }
          : {}),
      },
      body: JSON.stringify(input),
    });

  let res = await send();
  if (res.status === 401) {
    try {
      store.dispatch(
        sessionStarted(await store.dispatch(authApi.endpoints.refreshSession.initiate()).unwrap()),
      );
    } catch {
      store.dispatch(sessionEnded());
    }
    res = await send();
  }
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => null);
    throw new AssistantHttpError(
      res.status,
      body?.error?.message ?? 'The assistant is unavailable right now.',
    );
  }
  yield* readSse(res.body);
}

export interface AssistantStatus {
  enabled: boolean;
  model: string | null;
  vectorBackend: string;
  embeddedProducts: number;
}

export interface Transcript {
  sessionId: string;
  messages: { role: 'user' | 'assistant'; text: string; ui: AssistantUi[] }[];
}

export const assistantApi = baseApi.injectEndpoints({
  endpoints: build => ({
    getAssistantStatus: build.query<AssistantStatus, void>({
      query: () => '/assistant/status',
      transformResponse: unwrap<AssistantStatus>,
    }),
    getTranscript: build.query<Transcript, string>({
      query: id => `/assistant/sessions/${id}`,
      transformResponse: unwrap<Transcript>,
      keepUnusedDataFor: 0,
    }),
  }),
});

export const { useGetAssistantStatusQuery } = assistantApi;
