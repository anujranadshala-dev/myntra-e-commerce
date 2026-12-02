import { useEffect, type RefObject } from 'react';

/**
 * While the pointer is over a horizontal scroller, a vertical mouse wheel scrolls it sideways.
 * At either end the page scrolls normally again, so the user is never "trapped" in the strip.
 * Uses a non-passive listener: React's onWheel is passive and can't preventDefault.
 *
 * `active` must flip to true once the element is actually rendered. A ref object never changes identity,
 * so an effect keyed only on it would miss an element that mounts after data loads.
 */
export function useHorizontalWheel(ref: RefObject<HTMLElement | null>, active = true) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !active) return;
    const onWheel = (e: WheelEvent) => {
      // Trackpads already scroll horizontally, and pinch-zoom uses ctrl+wheel: leave both alone.
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const max = el.scrollWidth - el.clientWidth;
      const atStart = el.scrollLeft <= 0 && e.deltaY < 0;
      const atEnd = el.scrollLeft >= max - 1 && e.deltaY > 0;
      if (max <= 0 || atStart || atEnd) return;
      e.preventDefault();
      el.scrollBy({ left: e.deltaY, behavior: 'auto' });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [ref, active]);
}
