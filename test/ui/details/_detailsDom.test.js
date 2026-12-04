import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { el, add, button, section, rowSelect, termLine } from '../../../src/ui/details/_detailsDom.js';
import { fakeDoc } from '../../helpers/fakeDom.js';

test('el, add and section build nested nodes', () => {
  const doc = fakeDoc();
  const box = section(doc, 'Title');
  add(box, el(doc, 'p', 'x', 'hello'));
  strictEqual(box.className, 'details-section');
  strictEqual(box.children[0].textContent, 'Title');
  strictEqual(box.children[1].textContent, 'hello');
  strictEqual(section(doc).children.length, 0);
});

test('button fires its handler; rowSelect reports the parsed row', () => {
  const doc = fakeDoc();
  let clicks = 0;
  const b = button(doc, 'Go', () => { clicks += 1; }, { title: 'T', className: 'c' });
  b.fire('click');
  strictEqual(clicks, 1);
  strictEqual(b.title, 'T');
  const got = [];
  const sel = rowSelect(doc, [0, 2, 3], 2, (r) => got.push(r), 'Pick');
  strictEqual(sel.value, '2');
  strictEqual(sel.children.length, 3);
  sel.value = '3';
  sel.fire('change');
  deepStrictEqual(got, [3]);
});

test('section headings and term lines can carry glossary terms', () => {
  const heading = section(fakeDoc(), 'Odds', 'probability').children[0];
  strictEqual(heading.dataset.term, 'probability');
  strictEqual(heading.className, 'details-heading gloss');
  strictEqual(section(fakeDoc(), 'Plain').children[0].dataset.term, undefined);
  const line = termLine(fakeDoc(), 'phase', 'phase', '90 deg');
  strictEqual(line.children[0].dataset.term, 'phase');
  strictEqual(line.children[1].textContent, ' = 90 deg');
});
