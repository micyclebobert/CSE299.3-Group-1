// =============================================================================
// src/ui/shell/Toast.js
// -----------------------------------------------------------------------------
// One transient message element. show() replaces the text and (re)starts the
// auto-dismiss timer; hovering or focusing the toast pauses it, leaving resumes
// with the time that was left. onDismiss(message) runs when it goes away so the
// status bar can take over the text without ever showing it twice at once.
// Timers and clock are injected (defaults are the globals); DOM-only otherwise.
// =============================================================================

export const TOAST_MS = 6000;

export function Toast(el, { ttl = TOAST_MS, onDismiss = null, timers = null, now = () => Date.now() } = {}) {
  const t = timers ?? { set: (fn, ms) => globalThis.setTimeout(fn, ms), clear: (id) => globalThis.clearTimeout(id) };
  let message = '';
  let timer = null;
  let remaining = ttl;
  let startedAt = 0;

  function stop() {
    if (timer !== null) { t.clear(timer); timer = null; }
  }

  function start(ms) {
    stop();
    remaining = ms;
    startedAt = now();
    timer = t.set(dismiss, ms);
    if (timer && typeof timer.unref === 'function') timer.unref();
  }

  function dismiss() {
    stop();
    if (message === '') return;
    const gone = message;
    message = '';
    el.textContent = '';
    if (typeof onDismiss === 'function') onDismiss(gone);
  }

  function pause() {
    if (timer === null) return;
    remaining = Math.max(0, remaining - (now() - startedAt));
    stop();
  }

  function resume() {
    if (message !== '' && timer === null) start(Math.max(500, remaining));
  }

  function show(text) {
    message = String(text);
    el.textContent = message;
    start(ttl);
  }

  if (typeof el.addEventListener === 'function') {
    el.addEventListener('mouseenter', pause);
    el.addEventListener('mouseleave', resume);
    el.addEventListener('focusin', pause);
    el.addEventListener('focusout', resume);
    el.addEventListener('click', dismiss);
  }

  return { show, dismiss, pause, resume, get active() { return message !== ''; }, get message() { return message; } };
}
