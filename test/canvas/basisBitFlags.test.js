import { test } from 'node:test';
import { deepStrictEqual } from 'assert';
import { basisBitFlags } from '../../src/canvas/basisBitFlags.js';

test('row q is bit q of the basis index', () => {
  deepStrictEqual(basisBitFlags(5, 3), [true, false, true]);
  deepStrictEqual(basisBitFlags(0, 2), [false, false]);
  deepStrictEqual(basisBitFlags(6, 3), [false, true, true]);
});

test('null, fractional and out-of-range indices mark no row', () => {
  deepStrictEqual(basisBitFlags(null, 2), [false, false]);
  deepStrictEqual(basisBitFlags(1.5, 2), [false, false]);
  deepStrictEqual(basisBitFlags(4, 2), [false, false]);
  deepStrictEqual(basisBitFlags(-1, 2), [false, false]);
});
