import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { phaseHue, matchesKet, collectEntries, stateRows, amplitudeText, phaseText, probabilityText } from '../../../src/ui/panel/_stateTable.js';

const amp = (re, im) => ({ re, im, prob: re * re + im * im });

test('phaseHue wraps the amplitude angle into [0, 360)', () => {
  strictEqual(phaseHue(1, 0), 0);
  strictEqual(phaseHue(0, 1), 90);
  strictEqual(phaseHue(-1, 0), 180);
  strictEqual(phaseHue(0, -1), 270);
});

test('matchesKet compares the bit string and ignores punctuation', () => {
  ok(matchesKet('|101⟩', '10'));
  ok(matchesKet('|101⟩', '|01'));
  ok(!matchesKet('|101⟩', '11'));
  ok(matchesKet('|101⟩', ''));
  ok(matchesKet('|101⟩', 'abc'), 'a query without bits filters nothing');
});

test('collectEntries lists every state of a small register with big-endian labels', () => {
  const app = { numQubits: 2, amplitudes: () => [amp(0.6, 0), amp(0, 0), amp(0, 0.8), amp(0, 0)] };
  const got = collectEntries(app);
  deepStrictEqual(got.entries.map((e) => e.label), ['|00⟩', '|01⟩', '|10⟩', '|11⟩']);
  strictEqual(got.truncated, false);
});

test('collectEntries falls back to the bounded top query for large registers', () => {
  const entries = [{ index: 3, re: 1, im: 0, prob: 1 }];
  const app = { numQubits: 10, topAmplitudes: (k) => { strictEqual(typeof k, 'number'); return { entries, total: 5 }; } };
  const got = collectEntries(app);
  strictEqual(got.entries[0].label, '|0000000011⟩');
  strictEqual(got.truncated, true);
  strictEqual(got.total, 5);
  deepStrictEqual(collectEntries({ numQubits: 10 }).entries, []);
});

test('stateRows hides ~0 amplitudes, filters and sorts', () => {
  const app = { numQubits: 2, amplitudes: () => [amp(0.5, 0), amp(0, 0), amp(0.5, 0), amp(Math.sqrt(0.5), 0)] };
  const { entries } = collectEntries(app);
  deepStrictEqual(stateRows(entries).map((e) => e.index), [0, 2, 3]);
  deepStrictEqual(stateRows(entries, { hideZero: false }).map((e) => e.index), [0, 1, 2, 3]);
  deepStrictEqual(stateRows(entries, { sort: 'prob' }).map((e) => e.index), [3, 0, 2]);
  deepStrictEqual(stateRows(entries, { filter: '1', hideZero: false }).map((e) => e.index), [1, 2, 3]);
});

test('cell text follows the exact / decimal toggle', () => {
  const e = { re: Math.SQRT1_2, im: 0, prob: 0.5 };
  strictEqual(amplitudeText(e, true), '1/√2');
  strictEqual(amplitudeText(e, false), '0.7071 + 0.0000i');
  strictEqual(amplitudeText({ re: 0, im: -1, prob: 1 }, false), '0.0000 - 1.0000i');
  strictEqual(phaseText({ re: 0, im: 1, prob: 1 }, true), 'π/2');
  strictEqual(phaseText({ re: 0, im: 1, prob: 1 }, false), `${(Math.PI / 2).toFixed(3)} rad`);
  strictEqual(phaseText({ re: 0, im: 0, prob: 0 }, true), '—');
  strictEqual(probabilityText(0.25), '25.00%');
});
