import { test } from 'node:test';
import { strictEqual, ok } from 'node:assert';
import { toolbarFit } from '../../../src/ui/shell/toolbarFit.js';

const widths = [50, 40, 60, 30, 70];
const total = (n, gap) => widths.slice(0, n).reduce((a, b) => a + b, 0) + gap * Math.max(0, n - 1);

test('everything fits with enough room, no More button needed', () => {
  strictEqual(toolbarFit(widths, total(5, 2), { moreWidth: 80, gap: 2 }), 5);
  strictEqual(toolbarFit(widths, 10000, { moreWidth: 80 }), 5);
  strictEqual(toolbarFit([], 0), 0);
});

test('on overflow the More button reserves its own width', () => {
  const available = total(5, 2) - 1;
  const n = toolbarFit(widths, available, { moreWidth: 80, gap: 2 });
  ok(n < 5);
  ok(total(n, 2) + 2 + 80 <= available, 'kept items plus the More button fit');
  if (n < 4) ok(total(n + 1, 2) + 2 + 80 > available, 'one more item would not fit');
});

test('visible count shrinks monotonically as the room shrinks and can reach zero', () => {
  let previous = Infinity;
  for (let room = 400; room >= 0; room -= 10) {
    const n = toolbarFit(widths, room, { moreWidth: 60, gap: 2 });
    ok(n <= previous);
    previous = n;
  }
  strictEqual(toolbarFit(widths, 20, { moreWidth: 60 }), 0);
});
