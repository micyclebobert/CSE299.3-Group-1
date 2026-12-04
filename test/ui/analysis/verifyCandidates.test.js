import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { verifyCandidates, overlap } from '../../../src/ui/analysis/verifyCandidates.js';
import { analytic } from '../../../src/sim/analytic.js';

test('overlap is 1 for identical states and ignores global phase', () => {
  const b = analytic.bellState();
  strictEqual(overlap(b, b).toFixed(9), '1.000000000');
  const flipped = { re: b.re.map((x) => -x), im: b.im };
  strictEqual(overlap(b, flipped).toFixed(9), '1.000000000');
});

test('candidates cover Bell, GHZ, QFT and basis states', () => {
  const bell = analytic.bellState();
  const best = verifyCandidates(bell.re, bell.im, 2, analytic)[0];
  strictEqual(best.name, 'the Bell state Φ+');
  const ghz = analytic.ghzState(3);
  strictEqual(verifyCandidates(ghz.re, ghz.im, 3, analytic)[0].name, 'the 3-qubit GHZ state');
  const qft = analytic.qftState(3, 5);
  strictEqual(verifyCandidates(qft.re, qft.im, 3, analytic)[0].name, 'the QFT of |101⟩');
  const zero = { re: Float64Array.of(1, 0, 0, 0), im: new Float64Array(4) };
  ok(verifyCandidates(zero.re, zero.im, 2, analytic).some((c) => c.name === 'the basis state |00⟩' && c.fidelity === 1));
});
