import { test } from 'node:test';
import { strictEqual } from 'node:assert';
import { readoutLegend } from '../../../src/ui/canvas/readoutLegend.js';

test('legend explains entanglement only when S_L > 0', () => {
  const mk = (sl) => ({ p1: Float64Array.of(0.5), bloch: Float64Array.of(0, 0, 0), entropy: Float64Array.of(sl) });
  strictEqual(readoutLegend(0, mk(0)).description.includes('Not entangled'), true);
  strictEqual(readoutLegend(0, mk(0.5)).description.includes('Maximally entangled with'), true);
  strictEqual(readoutLegend(0, mk(0.2)).description.includes('Partly entangled with'), true);
  strictEqual(readoutLegend(0, mk(0.5)).title, 'q0 readouts');
});

test('deferred legend carries the not-computed hint', async () => {
  const { deferredReadoutLegend } = await import('../../../src/ui/canvas/readoutLegend.js');
  const l = deferredReadoutLegend(3);
  strictEqual(l.title, 'q3 readouts');
  strictEqual(l.description.includes('not computed above 12 qubits'), true);
  strictEqual(l.description.includes('click to compute'), true);
});
