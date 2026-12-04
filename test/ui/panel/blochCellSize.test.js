import { test } from 'node:test';
import { strictEqual, ok } from 'node:assert';
import { blochCellSize, BLOCH_SIZE_DEFAULT, BLOCH_SIZE_MIN, BLOCH_SIZE_MAX } from '../../../src/ui/panel/blochCellSize.js';

test('unmeasured height keeps the default size', () => {
  strictEqual(blochCellSize(0), BLOCH_SIZE_DEFAULT);
  strictEqual(blochCellSize(Number.NaN), BLOCH_SIZE_DEFAULT);
});

test('size never leaves the min..max range', () => {
  strictEqual(blochCellSize(50), BLOCH_SIZE_MIN);
  strictEqual(blochCellSize(5000), BLOCH_SIZE_MAX);
});

test('size grows monotonically with the host height and leaves room for legend and caption', () => {
  let previous = 0;
  for (let h = 150; h <= 400; h += 10) {
    const size = blochCellSize(h, 30);
    ok(size >= previous);
    if (size > BLOCH_SIZE_MIN && size < BLOCH_SIZE_MAX) ok(size + 30 < h);
    previous = size;
  }
});
