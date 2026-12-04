import { test } from 'node:test';
import { ok, strictEqual } from 'node:assert';
import {
  blochLength, purityFromLength, linearEntropyFromLength, entanglementClass, purityWords, purityCaption, PURITY_DEFINITIONS, MAX_LINEAR_ENTROPY,
} from '../../../src/ui/details/purityWords.js';

const near = (a, b) => Math.abs(a - b) < 1e-12;

test('purity and S_L are consistent functions of the Bloch length', () => {
  for (const r of [0, 0.3, 0.7, 1]) {
    ok(near(purityFromLength(r) + linearEntropyFromLength(r), 1));
    ok(purityFromLength(r) >= 0.5 && purityFromLength(r) <= 1);
    ok(linearEntropyFromLength(r) >= 0 && linearEntropyFromLength(r) <= MAX_LINEAR_ENTROPY);
  }
  ok(near(blochLength({ x: 0, y: 3, z: 4 }), 5));
});

test('one classifier names pure, partial and maximal for every caller', () => {
  strictEqual(entanglementClass(0), 'pure');
  strictEqual(entanglementClass(1e-9), 'pure');
  strictEqual(entanglementClass(0.2), 'partial');
  strictEqual(entanglementClass(0.5), 'maximal');
  strictEqual(entanglementClass(NaN), 'pure');
  ok(purityWords(0).startsWith('pure') && purityWords(0.2).startsWith('partly') && purityWords(0.5).startsWith('maximally'));
});

test('caption and definitions use the same terms', () => {
  const c = purityCaption(1, 0);
  ok(c.startsWith('q1') && c.includes('|r| 0.00') && c.includes('0.50') && c.includes('S_L 0.50'), c);
  ok(PURITY_DEFINITIONS.purity.includes('Tr') && PURITY_DEFINITIONS.entropy.includes('0.5'));
});
