import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { measureOnceView } from '../../../src/ui/panel/measureOnceView.js';
import { makeEl, fakeDoc, textOf } from '../../helpers/fakeDom.js';

test('button click measures once and lists outcomes newest first', () => {
  const log = [];
  const app = { measureOnce: () => { log.unshift({ label: `|${log.length}⟩`, step: 2 }); }, getMeasureLog: () => log };
  const buttonEl = makeEl('button');
  const listEl = makeEl('div');
  const view = measureOnceView(app, { buttonEl, listEl, doc: fakeDoc() });
  view.render();
  ok(textOf(listEl).includes('No measurement yet'));
  buttonEl.handlers.click[0]();
  buttonEl.handlers.click[0]();
  strictEqual(listEl.children.length, 2);
  ok(listEl.children[0].className.includes('latest'));
  ok(textOf(listEl).includes('after step 2'));
});

test('missing elements are tolerated', () => {
  const view = measureOnceView({ getMeasureLog: () => [] }, { doc: fakeDoc() });
  view.render();
});
