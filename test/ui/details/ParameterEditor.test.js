import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { ParameterEditor } from '../../../src/ui/details/ParameterEditor.js';
import { fakeDoc, byClass } from '../../helpers/fakeDom.js';

function setup(over = {}) {
  const log = [];
  const queue = [];
  const timers = { set: (fn) => { queue.push(fn); return queue.length; }, clear: () => {} };
  const editor = ParameterEditor({
    doc: fakeDoc(), parameter: { thetaRad: 1, min: -2 * Math.PI, max: 2 * Math.PI }, timers,
    apply: (rad) => log.push(['apply', rad]), beginGesture: () => log.push(['begin']), endGesture: () => log.push(['end']),
    onTheta: (rad) => log.push(['theta', rad]), ...over,
  });
  const slider = byClass(editor.root, 'details-slider')[0];
  const number = byClass(editor.root, 'details-number')[0];
  return { editor, log, queue, slider, number, presets: byClass(editor.root, 'details-preset'), unit: byClass(editor.root, 'details-unit')[0] };
}

test('slider spans -2π..2π and shows the starting angle', () => {
  const { slider, number } = setup();
  strictEqual(Number(slider.min), -2 * Math.PI);
  strictEqual(Number(slider.max), 2 * Math.PI);
  strictEqual(number.value, '1');
});

test('dragging opens one gesture, debounces applies, and closes on release', () => {
  const { slider, log, queue, editor } = setup();
  slider.value = '0.5'; slider.fire('input');
  slider.value = '0.6'; slider.fire('input');
  strictEqual(log.filter((l) => l[0] === 'begin').length, 1);
  strictEqual(queue.length, 1, 'one debounce timer for the burst');
  strictEqual(editor.isDragging(), true);
  queue[0]();
  deepStrictEqual(log.filter((l) => l[0] === 'apply'), [['apply', 0.6]]);
  slider.value = '0.7'; slider.fire('input');
  slider.fire('change');
  deepStrictEqual(log.filter((l) => l[0] === 'apply').pop(), ['apply', 0.7]);
  strictEqual(log[log.length - 1][0], 'end');
  strictEqual(log.filter((l) => l[0] === 'begin').length, 1);
  strictEqual(editor.isDragging(), false);
});

test('presets apply exact pi fractions without a gesture', () => {
  const { presets, log } = setup();
  strictEqual(presets.length, 6);
  presets[4].fire('click');
  deepStrictEqual(log.filter((l) => l[0] === 'apply'), [['apply', Math.PI / 2]]);
  ok(!log.some((l) => l[0] === 'begin'));
});

test('unit toggle converts the number box; typed degrees convert to radians', () => {
  const { unit, number, log } = setup({ parameter: { thetaRad: Math.PI / 2, min: -7, max: 7 } });
  unit.fire('click');
  strictEqual(unit.textContent, 'deg');
  strictEqual(number.value, '90');
  number.value = '180'; number.fire('change');
  ok(Math.abs(log.filter((l) => l[0] === 'apply')[0][1] - Math.PI) < 1e-12);
  number.value = 'junk'; number.fire('change');
  strictEqual(log.filter((l) => l[0] === 'apply').length, 1);
});

test('typed values clamp to the gate range', () => {
  const { number, log } = setup({ parameter: { thetaRad: 0, min: 0, max: 1 } });
  number.value = '5'; number.fire('change');
  deepStrictEqual(log.filter((l) => l[0] === 'apply'), [['apply', 1]]);
});

test('unit toggle title names the current unit and the one it switches to', () => {
  const { unit } = setup();
  ok(/radians.*switch to degrees/i.test(unit.title));
  unit.fire('click');
  ok(/degrees.*switch to radians/i.test(unit.title));
});
