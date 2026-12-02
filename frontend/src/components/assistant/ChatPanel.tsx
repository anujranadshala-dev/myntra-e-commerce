import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowUp, Check, Loader2, ShoppingBag, Sparkles, Square, Star, X } from 'lucide-react';
import { useAppDispatch, useAppSelector, useAppStore } from '@/store/hooks';
import { setIsCartOpen } from '@/store/slices/uiSlice';
import { setIsAuthOpen } from '@/store/slices/authSlice';
import {
  assistantApi,
  AssistantHttpError,
  streamChat,
  useGetAssistantStatusQuery,
  type AssistantUi,
  type ProductCardData,
} from '@/api/assistantClient';
import { useShopActions } from '@/hooks/useShopActions';
import { formatPrice } from '@/utils/format';

interface UiMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  ui: AssistantUi[];
  error?: string;
}

const TOOL_LABEL: Record<string, string> = {
  search_products: 'Searching the catalogue…',
  get_product_details: 'Reading product details…',
  get_trending_products: 'Checking what’s trending…',
  get_my_orders: 'Looking up your orders…',
  prepare_add_to_cart: 'Preparing your bag…',
  get_store_info: 'Checking store policies…',
};

const STARTERS = [
  'What’s trending this week?',
  'White sneakers under ₹3000',
  'Where is my order?',
  'What is your return policy?',
];

const sessionKey = (userId?: string) => `assistant.session.${userId ?? 'guest'}`;
const readSession = (key: string) => {
  try {
    return sessionStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
};
const writeSession = (key: string, id: string | null) => {
  try {
    if (id) sessionStorage.setItem(key, id);
    else sessionStorage.removeItem(key);
  } catch {
    /* storage unavailable: conversation just won't survive a reload */
  }
};

/** Safe inline formatting: **bold** only. React escapes everything else, so model text can't inject HTML. */
function RichText({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/(\*\*[^*]+\*\*)/g)
        .map((part, i) =>
          part.startsWith('**') && part.endsWith('**') ? (
            <strong key={i}>{part.slice(2, -2)}</strong>
          ) : (
            <React.Fragment key={i}>{part}</React.Fragment>
          ),
        )}
    </>
  );
}

export const ChatPanel: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const store = useAppStore();
  const dispatch = useAppDispatch();
  const userId = useAppSelector(s => s.auth.user?.id);
  const { data: status } = useGetAssistantStatusQuery();

  const key = sessionKey(userId);
  const [sessionId, setSessionId] = useState<string | undefined>(() => readSession(key));
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Switching account (login/logout) starts a different conversation, never someone else's.
  const [prevKey, setPrevKey] = useState(key);
  if (key !== prevKey) {
    setPrevKey(key);
    setSessionId(readSession(key));
    setMessages([]);
  }

  // Restore the conversation after a reload.
  useEffect(() => {
    if (!sessionId || messages.length) return;
    const req = dispatch(assistantApi.endpoints.getTranscript.initiate(sessionId));
    req
      .unwrap()
      .then(t =>
        setMessages(t.messages.map((m, i) => ({ id: `r${i}`, role: m.role, text: m.text, ui: m.ui }))),
      )
      .catch(() => {
        writeSession(key, null);
        setSessionId(undefined);
      });
    return () => req.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the session changes
  }, [sessionId]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, activeTool]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const patchLast = (fn: (m: UiMessage) => UiMessage) =>
    setMessages(ms => (ms.length ? [...ms.slice(0, -1), fn(ms[ms.length - 1])] : ms));

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || streaming) return;
      setInput('');
      setStreaming(true);
      setMessages(ms => [
        ...ms,
        { id: crypto.randomUUID(), role: 'user', text: message, ui: [] },
        { id: crypto.randomUUID(), role: 'assistant', text: '', ui: [] },
      ]);
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        for await (const ev of streamChat({ message, sessionId }, store, controller.signal)) {
          if (ev.type === 'session') {
            setSessionId(ev.sessionId);
            writeSession(key, ev.sessionId);
          } else if (ev.type === 'text') {
            patchLast(m => ({ ...m, text: m.text + ev.delta }));
          } else if (ev.type === 'tool') {
            setActiveTool(ev.status === 'started' ? ev.name : null);
          } else if (ev.type === 'ui') {
            patchLast(m => ({ ...m, ui: [...m.ui, ev.event] }));
          } else if (ev.type === 'error') {
            patchLast(m => ({ ...m, error: ev.message }));
          }
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          patchLast(m => ({
            ...m,
            error: err instanceof AssistantHttpError ? err.message : 'Connection lost. Please try again.',
          }));
        }
      } finally {
        setStreaming(false);
        setActiveTool(null);
        abortRef.current = null;
      }
    },
    [streaming, sessionId, store, key],
  );

  const stop = () => abortRef.current?.abort();

  const newChat = () => {
    stop();
    writeSession(key, null);
    setSessionId(undefined);
    setMessages([]);
  };

  if (!open) return null;

  const disabled = status && !status.enabled;

  return (
    <div
      id="assistant-panel"
      role="dialog"
      aria-label="Shopping assistant"
      onKeyDown={e => e.key === 'Escape' && onClose()}
      className="fixed bottom-20 right-4 sm:bottom-24 sm:right-6 z-40 w-[380px] max-w-[calc(100vw-2rem)] h-[600px] max-h-[calc(100vh-7rem)] bg-white rounded-2xl shadow-2xl border border-gray-100 flex flex-col overflow-hidden font-sans"
    >
      <header className="px-4 py-3 bg-gradient-to-r from-rose-600 to-pink-500 text-white flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5" aria-hidden="true" />
          <div>
            <p className="text-sm font-black leading-none">Myra</p>
            <p className="text-[10px] text-rose-100">AI shopping assistant · may make mistakes</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              onClick={newChat}
              className="text-[10px] font-bold uppercase px-2 py-1 rounded hover:bg-white/15 cursor-pointer"
            >
              New chat
            </button>
          )}
          <button
            onClick={onClose}
            aria-label="Close assistant"
            className="p-1 rounded hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div
        ref={listRef}
        className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50/60"
        aria-live="polite"
        aria-busy={streaming}
      >
        {disabled ? (
          <p className="text-xs text-gray-600 bg-amber-50 border border-amber-200 rounded-lg p-3">
            The assistant isn’t configured on this server yet (missing <code>GEMINI_API_KEY</code>).
          </p>
        ) : messages.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-700">
              Hi! I can find products, check what’s trending, track your orders and answer questions about
              returns or delivery.
            </p>
            <div className="flex flex-wrap gap-2">
              {STARTERS.map(s => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="text-xs font-semibold px-3 py-1.5 rounded-full border border-rose-200 text-rose-700 bg-white hover:bg-rose-50 cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, i) => (
            <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : 'space-y-2'}>
              {m.role === 'user' ? (
                <p className="max-w-[85%] bg-gray-900 text-white text-sm rounded-2xl rounded-br-sm px-3.5 py-2 whitespace-pre-wrap">
                  {m.text}
                </p>
              ) : (
                <>
                  {m.ui.map((ui, j) => (
                    <UiBlock key={j} ui={ui} />
                  ))}
                  {m.text && (
                    <p className="max-w-[92%] bg-white border border-gray-100 text-gray-800 text-sm rounded-2xl rounded-bl-sm px-3.5 py-2 whitespace-pre-wrap shadow-xs">
                      <RichText text={m.text} />
                    </p>
                  )}
                  {streaming && i === messages.length - 1 && !m.text && (
                    <p className="text-xs text-gray-500 flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      {activeTool ? (TOOL_LABEL[activeTool] ?? 'Working…') : 'Thinking…'}
                    </p>
                  )}
                  {m.error && (
                    <p
                      role="alert"
                      className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"
                    >
                      {m.error}
                    </p>
                  )}
                </>
              )}
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={e => {
          e.preventDefault();
          void send(input);
        }}
        className="p-3 border-t border-gray-100 bg-white flex items-end gap-2"
      >
        <textarea
          ref={inputRef}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
          rows={1}
          maxLength={500}
          disabled={disabled}
          aria-label="Message the assistant"
          placeholder={disabled ? 'Assistant unavailable' : 'Ask about products, orders, returns…'}
          className="flex-1 resize-none max-h-28 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-rose-400"
        />
        {streaming ? (
          <button
            type="button"
            onClick={stop}
            aria-label="Stop generating"
            className="w-9 h-9 rounded-full bg-gray-900 text-white flex items-center justify-center cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim() || disabled}
            aria-label="Send"
            className="w-9 h-9 rounded-full bg-rose-600 text-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        )}
      </form>
    </div>
  );
};

// ---------------------------------------------------------------------------------------------

const UiBlock: React.FC<{ ui: AssistantUi }> = ({ ui }) =>
  ui.type === 'products' ? (
    <ProductStrip title={ui.title} products={ui.products} />
  ) : (
    <AddToBagProposal {...ui} />
  );

const ProductStrip: React.FC<{ title?: string; products: ProductCardData[] }> = ({ title, products }) => (
  <div>
    {title && (
      <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500 mb-1">{title}</p>
    )}
    <ul className="flex gap-2 overflow-x-auto pb-1 snap-x">
      {products.map(p => (
        <li key={p.id} className="w-32 shrink-0 snap-start">
          <Link
            to={`/product/${p.slug}`}
            className="block bg-white border border-gray-100 rounded-xl overflow-hidden hover:shadow-md transition-shadow"
          >
            {p.image && (
              <img
                src={p.image}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full aspect-[3/4] object-cover object-top bg-gray-100"
              />
            )}
            <div className="p-2">
              <p className="text-[10px] font-extrabold uppercase text-gray-900 truncate">{p.brand}</p>
              <p className="text-[11px] text-gray-600 truncate">{p.title}</p>
              <p className="text-xs mt-0.5">
                <span className="font-black text-gray-900">{formatPrice(p.price)}</span>
                {p.discountPercentage > 0 && (
                  <span className="text-[10px] font-bold text-rose-700 ml-1">
                    {p.discountPercentage}% off
                  </span>
                )}
              </p>
              {p.rating > 0 && (
                <p className="text-[10px] text-gray-500 flex items-center gap-0.5">
                  {p.rating} <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" aria-label="stars" />
                </p>
              )}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  </div>
);

/** Human in the loop: the assistant proposes, the shopper confirms. Uses the normal cart API. */
const AddToBagProposal: React.FC<{ product: ProductCardData; size: string; quantity: number }> = ({
  product,
  size,
  quantity,
}) => {
  const dispatch = useAppDispatch();
  const authed = useAppSelector(s => s.auth.status === 'authenticated');
  const { addItemToCart } = useShopActions();
  const [state, setState] = useState<'idle' | 'adding' | 'added' | 'error'>('idle');
  const [error, setError] = useState('');

  const confirm = async () => {
    if (!authed) return dispatch(setIsAuthOpen(true));
    setState('adding');
    // quantity > 1: add once per unit through the same validated cart API
    for (let i = 0; i < quantity; i++) {
      const r = await addItemToCart(product, size);
      if (!r.ok) {
        setState('error');
        setError(r.message ?? 'Could not add to bag');
        return;
      }
    }
    setState('added');
  };

  return (
    <div className="bg-white border border-rose-100 rounded-xl p-3 flex gap-3">
      {product.image && (
        <img
          src={product.image}
          alt=""
          className="w-14 h-18 object-cover object-top rounded-lg bg-gray-100 shrink-0"
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-extrabold uppercase text-gray-900">{product.brand}</p>
        <p className="text-xs text-gray-600 truncate">{product.title}</p>
        <p className="text-[11px] text-gray-500">
          Size {size} · Qty {quantity} ·{' '}
          <span className="font-bold text-gray-900">{formatPrice(product.price * quantity)}</span>
        </p>
        {state === 'added' ? (
          <div className="flex items-center gap-2 mt-1.5">
            <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
              <Check className="w-3.5 h-3.5" aria-hidden="true" /> Added
            </span>
            <button
              onClick={() => dispatch(setIsCartOpen(true))}
              className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
            >
              View bag
            </button>
          </div>
        ) : (
          <button
            onClick={confirm}
            disabled={state === 'adding'}
            className="mt-1.5 px-3 py-1.5 bg-rose-600 text-white text-[11px] font-extrabold uppercase rounded-lg flex items-center gap-1 disabled:opacity-60 cursor-pointer"
          >
            {state === 'adding' ? (
              <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
            ) : (
              <ShoppingBag className="w-3 h-3" aria-hidden="true" />
            )}
            Add to bag
          </button>
        )}
        {state === 'error' && (
          <p role="alert" className="text-[11px] font-bold text-rose-700 mt-1">
            {error}
          </p>
        )}
      </div>
    </div>
  );
};
