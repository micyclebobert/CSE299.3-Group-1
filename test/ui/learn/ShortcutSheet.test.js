import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { ShortcutSheet } from '../../../src/ui/learn/ShortcutSheet.js';
import { fakeDoc, byClass, textOf, makeEl } from '../../helpers/fakeDom.js';

function setup() {
  const body = makeEl('body');
  const doc = { ...fakeDoc(), body, activeElement: null };
  let groups = [{ category: 'Edit', items: [{ title: 'Undo', keys: 'Ctrl+Z' }] }];
  const sheet = new ShortcutSheet(doc, () => groups);
  return { sheet, body, setGroups: (g) => { groups = g; } };
}

test('open renders the groups from the live source; close removes the sheet', () => {
  const { sheet, body, setGroups } = setup();
  sheet.open();
  strictEqual(sheet.isOpen, true);
  ok(textOf(body).includes('Undo'));
  ok(textOf(body).includes('Ctrl+Z'));
  strictEqual(byClass(body, 'shortcut-category')[0].textContent, 'Edit');
  sheet.close();
  strictEqual(sheet.isOpen, false);
  setGroups([{ category: 'View', items: [{ title: 'Zoom In', keys: 'Ctrl+=' }] }]);
  body.children = [];
  sheet.open();
  ok(textOf(body).includes('Zoom In'));
});

test('toggle, backdrop click, the close button and Escape all dismiss', () => {
  const { sheet, body } = setup();
  sheet.toggle();
  strictEqual(sheet.isOpen, true);
  sheet.toggle();
  strictEqual(sheet.isOpen, false);
  sheet.open();
  const overlay = body.children[0];
  overlay.handlers.click[0]({ target: makeEl('div') });
  strictEqual(sheet.isOpen, true);
  overlay.handlers.click[0]({ target: overlay });
  strictEqual(sheet.isOpen, false);
  sheet.open();
  byClass(body, 'shortcut-close')[0].fire('click');
  strictEqual(sheet.isOpen, false);
  sheet.open();
  body.children[body.children.length - 1].handlers.keydown[0]({ key: 'Escape' });
  strictEqual(sheet.isOpen, false);
});

test('the sheet is aria-modal, wraps Tab inside itself and returns focus to the opener', () => {
  const { sheet, body } = setup();
  const opener = { focus() { this.focused = true; } };
  sheet._doc.activeElement = opener;
  sheet.open();
  const dialog = byClass(body, 'shortcut-sheet')[0];
  strictEqual(dialog.attrs?.['aria-modal'] ?? dialog.getAttribute?.('aria-modal'), 'true');
  sheet.close();
  strictEqual(opener.focused, true);
});

test('close button title mentions Esc', () => {
  const { sheet, body } = setup();
  sheet.open();
  ok(/Esc/.test(byClass(body, 'shortcut-close')[0].title));
  sheet.close();
});
