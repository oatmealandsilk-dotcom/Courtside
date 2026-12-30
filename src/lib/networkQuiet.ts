/**
 * The website. Settles once nothing new has finished downloading for a second (the map's
 * style, pictures and tiles are in), or after six seconds whatever is going
 * on, or as soon as `wanted` says it is no longer needed.
 */
export function networkQuiet(wanted: () => boolean, quietMs = 1000, maxMs = 6000): Promise<void> {
  return new Promise((resolve) => {
    const started = performance.now();
    let last = started;
    let watcher: PerformanceObserver | null = null;
    try {
      watcher = new PerformanceObserver(() => { last = performance.now(); });
      watcher.observe({ type: 'resource' });
    } catch { /* an older browser: the clock alone decides */ }
    const check = setInterval(() => {
      const now = performance.now();
      if (!wanted() || now - last >= quietMs || now - started >= maxMs) { clearInterval(check); watcher?.disconnect(); resolve(); }
    }, 200);
  });
}
