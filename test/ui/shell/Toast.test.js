import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { Toast, TOAST_MS } from '../../../src/ui/shell/Toast.js';

function clock() {
  let now = 0;
  const pending = new Map();
  let id = 0;
  return {
    now: () => now,
    timers: { set: (fn, ms) => { id += 1; pending.set(id, { fn, at: now + ms }); return id; }, clear: (i) => { pending.delete(i); } },
    advance(ms) {
      now += ms;
      for (const [i, t] of [...pending]) if (t.at <= now) { pending.delete(i); t.fn(); }
    },
    pending: () => pending.size,
  };
}

function el() {
  const handlers = {};
  return { textContent: '', handlers, addEventListener(t, fn) { handlers[t] = fn; } };
}

test('shows a message and auto-dismisses it after the ttl, reporting the text', () => {
  const c = clock();
  const node = el();
  const gone = [];
  const toast = Toast(node, { timers: c.timers, now: c.now, onDismiss: (t) => gone.push(t) });
  toast.show('Invalid JSON');
  strictEqual(node.textContent, 'Invalid JSON');
  strictEqual(toast.active, true);
  c.advance(TOAST_MS - 1);
  strictEqual(node.textContent, 'Invalid JSON');
  c.advance(1);
  strictEqual(node.textContent, '');
  strictEqual(toast.active, false);
  deepStrictEqual(gone, ['Invalid JSON']);
});

test('hovering pauses the countdown and leaving resumes with the time that was left', () => {
  const c = clock();
  const node = el();
  const toast = Toast(node, { timers: c.timers, now: c.now });
  toast.show('x');
  c.advance(4000);
  node.handlers.mouseenter();
  c.advance(60000);
  strictEqual(toast.active, true, 'paused while hovered');
  node.handlers.mouseleave();
  c.advance(1999);
  strictEqual(toast.active, true);
  c.advance(1);
  strictEqual(toast.active, false);
});

test('a new message restarts the timer; click dismisses; elements without listeners work', () => {
  const c = clock();
  const node = el();
  const toast = Toast(node, { timers: c.timers, now: c.now });
  toast.show('a');
  c.advance(5000);
  toast.show('b');
  c.advance(5000);
  strictEqual(node.textContent, 'b');
  node.handlers.click();
  strictEqual(node.textContent, '');
  strictEqual(c.pending(), 0);
  const bare = Toast({ textContent: '' }, { timers: c.timers, now: c.now });
  bare.show('ok');
  strictEqual(bare.message, 'ok');
});
