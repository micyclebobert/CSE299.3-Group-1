import { test } from 'node:test';
import { strictEqual } from 'assert';
import { elementFactory, labelled, paneShell } from '../../../src/ui/panel/_domHelpers.js';
import { fakeDoc, byClass } from '../../helpers/fakeDom.js';

test('elementFactory sets class and text; labelled wraps a control; paneShell adds heading and body', () => {
  const make = elementFactory(fakeDoc());
  const e = make('p', 'a', 'hi');
  strictEqual(e.className, 'a');
  strictEqual(e.textContent, 'hi');
  const control = make('select');
  const wrap = labelled(make, 'Model', control);
  strictEqual(wrap.children[0].textContent, 'Model');
  strictEqual(wrap.children[1], control);
  const pane = paneShell(make, 'Analyze', 'x');
  strictEqual(pane.el.children[0].textContent, 'Analyze');
  strictEqual(pane.el.children[1], pane.body);
  strictEqual(byClass(pane.el, 'insights-pane-body').length, 1);
});

test('titled sets the tooltip, returns the element and ignores empty text', async () => {
  const { titled } = await import('../../../src/ui/panel/_domHelpers.js');
  const e = elementFactory(fakeDoc())('p');
  strictEqual(titled(e, 'Hello'), e);
  strictEqual(e.title, 'Hello');
  strictEqual(titled(e, '').title, 'Hello');
  strictEqual(titled(e, undefined).title, 'Hello');
});
