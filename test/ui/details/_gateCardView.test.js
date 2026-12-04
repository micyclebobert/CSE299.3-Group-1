import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { renderGateCard } from '../../../src/ui/details/_gateCardView.js';
import { gateCardModel } from '../../../src/ui/details/_gateCard.js';
import { gateInfo } from '../../../src/gates/gateInfo.js';
import { makeEl, fakeDoc, byClass, textOf } from '../../helpers/fakeDom.js';

function render(gate, extra = {}) {
  const root = makeEl('div');
  const log = [];
  const info = gate.name ? gateInfo[gate.name] : null;
  const model = gateCardModel(gate, { info, columnObj: { gates: [gate] }, numQubits: 3, column: 0, row: gate.target, ...extra });
  const rec = (n) => (...a) => { log.push([n, ...a]); return { conflict: false }; };
  const actions = { setTheta: rec('theta'), beginGesture: rec('begin'), endGesture: rec('end'), move: rec('move'), polarity: rec('pol'), add: rec('add'), remove: rec('rm'), target2: rec('t2'), replace: rec('replace'), editSubcircuit: rec('edit') };
  renderGateCard(root, model, { doc: fakeDoc(), actions, info, state: { unit: 'rad', setUnit() {} } });
  return { root, log };
}

test('fixed gate card: description, effect, matrix, no parameter editor', () => {
  const { root } = render({ name: 'H', target: 0, controls: [] });
  const text = textOf(root);
  ok(text.includes('Hadamard'));
  ok(text.includes('What it does'));
  strictEqual(byClass(root, 'details-cell').length, 4);
  strictEqual(byClass(root, 'details-slider').length, 0);
});

test('rotation gate card re-renders its matrix while theta previews', () => {
  const { root } = render({ name: 'Rz', target: 0, thetaRad: 0, controls: [] });
  const before = byClass(root, 'details-cell').map((c) => c.textContent).join();
  const slider = byClass(root, 'details-slider')[0];
  slider.value = String(Math.PI); slider.fire('input');
  const after = byClass(root, 'details-cell').map((c) => c.textContent).join();
  ok(before !== after);
});

test('replace dropdown calls the replace action; controls editor is present', () => {
  const { root, log } = render({ name: 'X', target: 1, controls: [{ row: 0, on: true }] }, { replacements: [{ name: 'Y', label: 'Y' }] });
  const select = root.all('select').find((s) => s.attrs['aria-label'] === 'Replace gate with');
  select.value = 'Y'; select.fire('change');
  select.value = ''; select.fire('change');
  deepStrictEqual(log, [['replace', 'Y']]);
  strictEqual(byClass(root, 'details-toggle').length, 1);
});

test('subcircuit box shows name, rows and an edit button only', () => {
  const { root, log } = render({ subcircuit: 'Bell', target: 0, rows: [0, 1], controls: [] });
  ok(textOf(root).includes('Bell: 2 rows'));
  byClass(root, 'details-edit')[0].fire('click');
  strictEqual(log.length, 1);
  strictEqual(log[0][0], 'edit');
  strictEqual(byClass(root, 'details-slider').length, 0);
});
