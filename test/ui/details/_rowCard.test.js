import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { rowCardModel } from '../../../src/ui/details/_rowCard.js';

test('row card wording follows the shared S_L classifier', () => {
  const mk = (sl) => rowCardModel(0, { p1: [0.5], bloch: [0, 0, 0], entropy: [sl] }).purity;
  ok(mk(0).startsWith('pure, not entangled'));
  ok(mk(0.25).startsWith('partly entangled'));
  ok(mk(0.5).startsWith('maximally entangled'));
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
  strictEqual(rowCardModel(2, null).title, 'q2');
});
