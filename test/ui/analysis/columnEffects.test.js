import { test } from 'node:test';
import { ok, strictEqual, deepStrictEqual } from 'node:assert';
import { columnEffects, phaseSentence, phaseChanges, entanglementSentence, bellName } from '../../../src/ui/analysis/columnEffects.js';

const S = Math.SQRT1_2;
const st = (re, im) => ({ re: Float64Array.from(re), im: Float64Array.from(im ?? re.map(() => 0)) });

test('Z on |+> is described as a sign flip of |1> with probabilities unchanged', () => {
  const text = phaseSentence(st([S, S]), st([S, -S]), 1);
  ok(text.includes('|1⟩ picks up a phase of π (sign flip)'), text);
  ok(text.includes('probabilities unchanged'));
});

test('CZ on |++> flips only |11>', () => {
  const before = st([0.5, 0.5, 0.5, 0.5]);
  const after = st([0.5, 0.5, 0.5, -0.5]);
  ok(phaseSentence(before, after, 2).startsWith('|11⟩ picks up a phase of π'));
});

test('S gives a quarter turn, T an eighth turn', () => {
  ok(phaseSentence(st([S, S]), st([S, 0], [0, S]), 1).includes('π/2'));
  ok(phaseSentence(st([S, S]), st([S, S * Math.SQRT1_2], [0, S * Math.SQRT1_2]), 1).includes('π/4'));
});

test('a global phase or a probability-only change reports no phase change', () => {
  strictEqual(phaseSentence(st([1, 0]), st([0, 0], [1, 0]), 1), null);
  strictEqual(phaseSentence(st([1, 0]), st([S, S]), 1), null);
  deepStrictEqual(phaseChanges(st([1, 0]), st([0, 1]), 1).groups, []);
});

test('entanglement created and destroyed are named, with the Bell state', () => {
  const product = st([S, 0, S, 0]); // (|00> + |10>)/sqrt2 : q0=0, q1 plus
  const bell = st([S, 0, 0, S]);
  strictEqual(entanglementSentence(product, bell, 2), 'q0 and q1 are now entangled (Bell state Φ+)');
  strictEqual(entanglementSentence(bell, product, 2), 'q0 and q1 are no longer entangled');
  strictEqual(entanglementSentence(product, product, 2), null);
  strictEqual(bellName(st([S, 0, 0, -S])), 'Φ−');
  strictEqual(bellName(st([0, S, S, 0])), 'Ψ+');
  strictEqual(bellName(st([1, 0, 0, 0])), null);
});

test('columnEffects combines phase and entanglement sentences and tolerates missing states', () => {
  strictEqual(columnEffects(null, st([1, 0]), 1).length, 0);
  strictEqual(columnEffects(st([S, S, 0, 0]), st([S, 0, 0, S]), 2).length, 1);
});
