import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { ControlsEditor } from '../../../src/ui/details/ControlsEditor.js';
import { fakeDoc, byClass, textOf } from '../../helpers/fakeDom.js';

function setup(model) {
  const log = [];
  const actions = {
    move: (a, b) => log.push(['move', a, b]), polarity: (r, on) => log.push(['polarity', r, on]),
    add: (r, on) => log.push(['add', r, on]), remove: (r) => log.push(['remove', r]), target2: (r) => log.push(['t2', r]),
  };
  return { root: ControlsEditor({ doc: fakeDoc(), model, actions }), log };
}
const base = { controls: [], addableRows: [], target2: null };

test('no controls shows a hint and no add row when no rows are free', () => {
  const { root } = setup(base);
  ok(textOf(root).includes('No controls'));
  strictEqual(byClass(root, 'details-add').length, 0);
});
test('each control has a row dropdown, polarity toggle and remove button', () => {
  const { root, log } = setup({ ...base, controls: [{ row: 0, on: true, removable: true, options: [0, 1] }, { row: 2, on: false, removable: true, options: [1, 2] }] });
  const toggles = byClass(root, 'details-toggle');
  strictEqual(toggles[0].textContent, 'Control');
  strictEqual(toggles[1].textContent, 'Anti');
  toggles[0].fire('click'); toggles[1].fire('click');
  byClass(root, 'details-remove')[1].fire('click');
  const select = root.all('select')[0];
  select.value = '1'; select.fire('change');
  deepStrictEqual(log, [['polarity', 0, false], ['polarity', 2, true], ['remove', 2], ['move', 0, 1]]);
});

test('add buttons use the chosen free row; second target chooser reports its row', () => {
  const { root, log } = setup({ ...base, addableRows: [3, 4], target2: { row: 1, options: [1, 3, 4] } });
  const [t2, newRow] = root.all('select');
  t2.value = '3'; t2.fire('change');
  newRow.value = '4';
  const adds = byClass(root, 'details-add');
  adds[0].fire('click'); adds[1].fire('click');
  deepStrictEqual(log, [['t2', 3], ['add', 4, true], ['add', 4, false]]);
});

test('locked controls offer no remove button', () => {
  const { root } = setup({ ...base, controls: [{ row: 0, on: true, removable: false, options: [0, 1] }] });
  strictEqual(byClass(root, 'details-remove').length, 0);
  strictEqual(byClass(root, 'details-toggle').length, 1);
});
