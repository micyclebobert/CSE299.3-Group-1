// =============================================================================
// src/ui/panel/_blochAnimator.js
// -----------------------------------------------------------------------------
// requestAnimationFrame loop for the Bloch arrow glide, with injectable raf/clock
// so it is testable, plus the reduced-motion preference check.
// =============================================================================

const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2);

export function animateBloch({
  duration, onFrame, onDone,
  raf = globalThis.requestAnimationFrame ? (fn) => globalThis.requestAnimationFrame(fn) : null,
  now = () => globalThis.performance.now(),
}) {
  let cancelled = false;
  const finish = () => { onFrame(1); if (onDone) onDone(); };
  if (typeof raf !== 'function') { finish(); return () => {}; }
  const start = now();
  const tick = () => {
    if (cancelled) return;
    const x = duration > 0 ? Math.max(0, Math.min(1, (now() - start) / duration)) : 1;
    if (x >= 1) { finish(); return; }
    onFrame(easeInOutCubic(x));
    raf(tick);
  };
  raf(tick);
  return () => { cancelled = true; };
}

export function prefersReducedMotion(win = globalThis.window) {
  if (!win || typeof win.matchMedia !== 'function') return false;
  const q = win.matchMedia('(prefers-reduced-motion: reduce)');
  return Boolean(q && q.matches);
}
