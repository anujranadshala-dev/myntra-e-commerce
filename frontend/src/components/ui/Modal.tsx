import React, { useEffect, useId, useRef } from 'react';

interface ModalProps {
  onClose: () => void;
  /** Accessible name announced by screen readers. */
  title: string;
  children: React.ReactNode;
  /** Tailwind max-width class for the panel, e.g. `max-w-3xl`. */
  maxWidth?: string;
  /** Extra classes for the panel (layout, height). */
  className?: string;
  /** Render as a right-side drawer instead of a centered dialog. */
  variant?: 'dialog' | 'drawer';
}

/** Open modals, innermost last. Only the top one handles Escape/Tab, so nested modals behave. */
const modalStack: symbol[] = [];

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Shared accessible overlay:
 * - role="dialog" + aria-modal + aria-labelledby
 * - Escape closes, backdrop click closes
 * - focus moves into the dialog, is trapped while open, and is restored on close
 * - body scroll is locked while open
 */
export const Modal: React.FC<ModalProps> = ({
  onClose,
  title,
  children,
  maxWidth = 'max-w-3xl',
  className = '',
  variant = 'dialog',
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const id = Symbol('modal');
    modalStack.push(id);
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';

    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== id) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusables.length === 0) return;
      const firstEl = focusables[0];
      const lastEl = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      modalStack.splice(modalStack.indexOf(id), 1);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.();
    };
  }, []);

  const isDrawer = variant === 'drawer';

  return (
    <div
      className={`fixed inset-0 z-50 font-sans ${
        isDrawer ? 'overflow-hidden' : 'flex items-center justify-center p-4 overflow-y-auto'
      }`}
    >
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={
          isDrawer
            ? `fixed inset-y-0 right-0 w-screen ${maxWidth} bg-white shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 outline-none ${className}`
            : `relative bg-white rounded-2xl ${maxWidth} w-full my-8 overflow-hidden shadow-2xl border border-gray-100 text-gray-900 outline-none ${className}`
        }
      >
        <h2 id={titleId} className="sr-only">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
};
