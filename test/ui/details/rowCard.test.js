import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { rowCardModel, purityWords } from '../../../src/ui/details/rowCard.js';

test('purity wording follows the Bloch vector length', () => {
  ok(purityWords(1).startsWith('pure, not entangled'));
  ok(purityWords(0.5).startsWith('partly entangled'));
  ok(purityWords(0).startsWith('maximally entangled'));
});

test('row model derives P(0)/P(1) and the vector for the chosen row', () => {
  const readouts = { p1: Float64Array.of(0, 0.5), bloch: Float64Array.of(0, 0, 1, 1, 0, 0), entropy: Float64Array.of(0, 0.25) };
  const r = rowCardModel(1, readouts);
  strictEqual(r.available, true);
  strictEqual(r.p1, 0.5);
  strictEqual(r.p0, 0.5);
  strictEqual(r.length, 1);
  strictEqual(r.entropy, 0.25);
  strictEqual(r.bloch.x, 1);
  strictEqual(rowCardModel(0, readouts).bloch.z, 1);
});

test('missing readouts or an out-of-range row mark the card unavailable', () => {
  strictEqual(rowCardModel(0, null).available, false);
  strictEqual(rowCardModel(5, { p1: [0], bloch: [0, 0, 1], entropy: [0] }).available, false);
  strictEqual(rowCardModel(2, null).title, 'Row 2');
});
