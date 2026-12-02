const cache = new Map<string, Promise<void>>();

/** Loads a third-party script once (e.g. the Razorpay checkout). Concurrent callers share the same promise. */
export function loadScript(src: string): Promise<void> {
  let pending = cache.get(src);
  if (!pending) {
    pending = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        cache.delete(src);
        reject(new Error(`Failed to load ${src}`));
      };
      document.body.appendChild(script);
    });
    cache.set(src, pending);
  }
  return pending;
}
