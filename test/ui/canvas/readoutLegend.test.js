import { test } from 'node:test';
import { strictEqual } from 'node:assert';
import { readoutLegend } from '../../../src/ui/canvas/readoutLegend.js';

test('legend explains entanglement only when S_L > 0', () => {
  const mk = (sl) => ({ p1: Float64Array.of(0.5), bloch: Float64Array.of(0, 0, 0), entropy: Float64Array.of(sl) });
  strictEqual(readoutLegend(0, mk(0)).description.includes('Not entangled'), true);
  strictEqual(readoutLegend(0, mk(0.5)).description.includes('Entangled with'), true);
  strictEqual(readoutLegend(0, mk(0.5)).title, 'Row q0 readouts');
});
