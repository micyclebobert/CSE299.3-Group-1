import { test } from 'node:test';
import { ok, strictEqual } from 'assert';
import { renderBasisCard } from '../../../src/ui/details/_basisCardView.js';
import { makeEl, fakeDoc, textOf } from '../../helpers/fakeDom.js';

const model = { title: '|01⟩', index: 1, bits: [{ row: 0, value: 1 }, { row: 1, value: 0 }], available: true, amplitude: '1', magnitude: 1, phase: '0', probability: '100%' };

test('card shows the ket, row bits and current-step amplitude', () => {
  const root = makeEl('div');
  renderBasisCard(root, model, { doc: fakeDoc(), onClear() {} });
  const text = textOf(root).replace(/ \| /g, '');
  ok(text.includes('Basis state |01⟩') && text.includes('q0=1') && text.includes('q1=0') && text.includes('phase = 0'));
});

test('an unavailable state says so and the clear button calls back', () => {
  const root = makeEl('div');
  let cleared = 0;
  renderBasisCard(root, { ...model, available: false }, { doc: fakeDoc(), onClear: () => { cleared += 1; } });
  ok(textOf(root).includes('No state available'));
  root.all('button')[0].handlers.click[0]();
  strictEqual(cleared, 1);
});
