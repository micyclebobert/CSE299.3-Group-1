import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { basisCardModel } from '../../../src/ui/details/_basisCard.js';
import { renderBasisCard } from '../../../src/ui/details/_basisCardView.js';
import { makeEl, fakeDoc, textOf } from '../../helpers/fakeDom.js';

const state = (re, im) => ({ size: () => re.length, getRe: (i) => re[i], getIm: (i) => im[i], probability: (i) => re[i] ** 2 + im[i] ** 2 });

test('model lists the bit of each row and the amplitude at that state', () => {
  const s = state([Math.SQRT1_2, 0, 0, 0], [0, 0, 0, Math.SQRT1_2]);
  const m = basisCardModel(3, s, 2);
  strictEqual(m.title, '|11⟩');
  deepStrictEqual(m.bits, [{ row: 0, value: 1 }, { row: 1, value: 1 }]);
  strictEqual(m.amplitude, 'i/√2');
  strictEqual(m.phase, 'π/2');
  ok(Math.abs(m.magnitude - Math.SQRT1_2) < 1e-12);
  strictEqual(basisCardModel(1, s, 2).phase, '—', 'zero amplitudes have no phase');
});

test('model without a state is unavailable but still lists bits', () => {
  const m = basisCardModel(2, null, 2);
  strictEqual(m.available, false);
  deepStrictEqual(m.bits.map((b) => b.value), [0, 1]);
});

test('view shows the bits and a clear button', () => {
  const root = makeEl('div');
  let cleared = 0;
  renderBasisCard(root, basisCardModel(2, state([0, 0, 1, 0], [0, 0, 0, 0]), 2), { doc: fakeDoc(), onClear: () => { cleared += 1; } });
  const text = textOf(root).replace(/ \| /g, '');
  ok(text.includes('|10⟩') && text.includes('q1=1') && text.includes('probability = 100'));
  root.all('button')[0].handlers.click[0]();
  strictEqual(cleared, 1);
});
