import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { GeneratePane, NO_MODEL_HINT } from '../../../src/ui/panel/GeneratePane.js';
import { fakeDoc } from '../../helpers/fakeDom.js';

test('update toggles visibility and the ready-gated button with an explanatory tooltip', () => {
  const pane = GeneratePane({ doc: fakeDoc(), onGenerate() {} });
  pane.update({ visible: false, ready: false });
  strictEqual(pane.el.style.display, 'none');
  strictEqual(pane.button.disabled, true);
  strictEqual(pane.button.title, NO_MODEL_HINT);
  pane.update({ visible: true, ready: true });
  strictEqual(pane.el.style.display, '');
  strictEqual(pane.button.disabled, false);
  ok(pane.button.title !== NO_MODEL_HINT);
});

test('button click and Ctrl/Cmd+Enter generate; a disabled button blocks the shortcut', () => {
  let n = 0;
  const pane = GeneratePane({ doc: fakeDoc(), onGenerate: () => { n += 1; } });
  const key = (e) => pane.prompt.handlers.keydown.forEach((h) => h(e));
  pane.update({ visible: true, ready: false });
  key({ key: 'Enter', ctrlKey: true });
  strictEqual(n, 0);
  pane.update({ visible: true, ready: true });
  key({ key: 'Enter', ctrlKey: true });
  key({ key: 'Enter' });
  pane.button.fire('click');
  strictEqual(n, 2);
});

test('the Generate button and prompt have tooltips from the start, before any update()', () => {
  const pane = GeneratePane({ doc: fakeDoc(), onGenerate() {} });
  ok(/preview/.test(pane.button.title) && /Apply/.test(pane.button.title));
  ok(/Ctrl\+Enter/.test(pane.prompt.title));
});
