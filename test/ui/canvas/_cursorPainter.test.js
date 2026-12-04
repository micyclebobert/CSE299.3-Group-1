import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { paintCursor } from '../../../src/ui/canvas/_cursorPainter.js';

function fakeCtx() {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (_, name) => (name === 'calls' ? calls : (...args) => { calls.push([name, ...args]); }),
    set: (_, name, value) => { calls.push(['set', name, value]); return true; },
  });
  return ctx;
}

test('a cursor cell strokes its outline and writes the armed ghost label', () => {
  const ctx = fakeCtx();
  paintCursor(ctx, { kind: 'cursorCell', x: 0, y: 0, w: 50, h: 40, color: 'c', label: 'H' });
  ok(ctx.calls.some((c) => c[0] === 'strokeRect'));
  ok(ctx.calls.some((c) => c[0] === 'fillText' && c[1] === 'H'));
  strictEqual(ctx.calls[0][0], 'save');
  strictEqual(ctx.calls[ctx.calls.length - 1][0], 'restore');
});

test('a cursor without an armed gate draws no label; a paste preview is dashed', () => {
  const bare = fakeCtx();
  paintCursor(bare, { kind: 'cursorCell', x: 0, y: 0, w: 50, h: 40, color: 'c', label: null });
  ok(!bare.calls.some((c) => c[0] === 'fillText'));
  const paste = fakeCtx();
  paintCursor(paste, { kind: 'pastePreview', x: 0, y: 0, w: 100, h: 80, color: 'c', label: 'Paste' });
  ok(paste.calls.some((c) => c[0] === 'setLineDash' && c[1].length > 0));
});
