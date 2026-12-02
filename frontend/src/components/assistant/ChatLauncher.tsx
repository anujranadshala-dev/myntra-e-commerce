import React, { lazy, Suspense, useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';

/** The panel (and its streaming client) loads on first open. The launcher button costs almost nothing. */
const ChatPanel = lazy(() => import('./ChatPanel').then(m => ({ default: m.ChatPanel })));

export const ChatLauncher: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [everOpened, setEverOpened] = useState(false);

  const toggle = () => {
    setOpen(o => !o);
    setEverOpened(true);
  };

  return (
    <>
      {everOpened && (
        <Suspense
          fallback={
            open ? (
              <div className="fixed bottom-24 right-4 sm:right-6 z-40 w-12 h-12 bg-white rounded-full shadow-lg flex items-center justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-rose-700" aria-label="Loading assistant" />
              </div>
            ) : null
          }
        >
          {/* Kept mounted while closed so the conversation and any in-flight answer survive. */}
          <ChatPanel open={open} onClose={() => setOpen(false)} />
        </Suspense>
      )}
      <button
        onClick={toggle}
        aria-expanded={open}
        aria-controls="assistant-panel"
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex items-center gap-2 pl-4 pr-5 py-3 rounded-full bg-gradient-to-r from-rose-600 to-pink-500 text-white font-extrabold text-xs uppercase tracking-wider shadow-xl hover:shadow-2xl hover:scale-[1.03] transition-all cursor-pointer"
      >
        {open ? (
          <X className="w-4 h-4" aria-hidden="true" />
        ) : (
          <Sparkles className="w-4 h-4" aria-hidden="true" />
        )}
        {open ? 'Close' : 'Ask Myra'}
      </button>
    </>
  );
};
