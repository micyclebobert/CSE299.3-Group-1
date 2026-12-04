import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { gateCounts, topOutcomes, summaryCardModel } from '../../../src/ui/details/_summaryCard.js';

const circuit = {
  numQubits: 2,
  columns: [{ gates: [{ name: 'H', target: 0 }] }, { gates: [{ name: 'CNOT', target: 1 }, { name: 'H', target: 0 }] }, { gates: [{ subcircuit: 'Box', target: 0 }] }],
};
const st = (p) => ({ numQubits: () => 2, size: () => 4, probability: (i) => p[i] });

test('gate counts group by name and sort by count then name', () => {
  deepStrictEqual(gateCounts(circuit), [{ name: 'H', count: 2 }, { name: 'Box', count: 1 }, { name: 'CNOT', count: 1 }]);
});

test('top outcomes are the largest non-zero probabilities', () => {
  deepStrictEqual(topOutcomes(st([0.1, 0.4, 0, 0.5])).map((o) => o.label), ['|11⟩', '|01⟩', '|00⟩']);
  strictEqual(topOutcomes(st([0.1, 0.4, 0, 0.5]), 1).length, 1);
  strictEqual(topOutcomes(null), null);
});

test('summary model combines size, step and outcomes', () => {
  const m = summaryCardModel({ circuit, step: 2, total: 5, state: st([1, 0, 0, 0]), note: 'x' });
  strictEqual(m.qubits, 2);
  strictEqual(m.columns, 3);
  strictEqual(m.totalGates, 4);
  strictEqual(m.step, 2);
  strictEqual(m.total, 5);
  strictEqual(m.outcomes.length, 1);
  strictEqual(m.note, 'x');
  strictEqual(summaryCardModel({ circuit, step: 0, total: 0, state: null }).outcomes, null);
});

test('lesson text is carried into the model and defaults to empty', () => {
  const circuit = { numQubits: 1, columns: [] };
  strictEqual(summaryCardModel({ circuit, step: 0, total: 0, state: null, lesson: 'Look here' }).lesson, 'Look here');
  strictEqual(summaryCardModel({ circuit, step: 0, total: 0, state: null }).lesson, '');
});
