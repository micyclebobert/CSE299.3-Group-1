import { test } from 'node:test';
import { strictEqual } from 'assert';
import { isEditableTarget } from '../../../src/ui/shell/isEditableTarget.js';

const el = (tagName, extra = {}) => ({ tagName, closest: () => null, ...extra });

test('isEditableTarget: text controls are editable', () => {
  for (const tag of ['INPUT', 'TEXTAREA', 'SELECT', 'input']) {
    strictEqual(isEditableTarget({ target: el(tag) }), true);
  }
});

test('isEditableTarget: contenteditable and dialog descendants are editable', () => {
  strictEqual(isEditableTarget({ target: el('DIV', { isContentEditable: true }) }), true);
  strictEqual(isEditableTarget({ target: el('DIV', { closest: () => ({}) }) }), true);
});

test('isEditableTarget: canvas, body and missing targets are not editable', () => {
  strictEqual(isEditableTarget({ target: el('CANVAS') }), false);
  strictEqual(isEditableTarget({ target: el('BODY') }), false);
  strictEqual(isEditableTarget({}), false);
  strictEqual(isEditableTarget(null), false);
});

test('isEditableTarget: buttons only count when includeButtons is set', () => {
  strictEqual(isEditableTarget({ target: el('BUTTON') }), false);
  strictEqual(isEditableTarget({ target: el('BUTTON') }, { includeButtons: true }), true);
});

test('isEditableTarget: strict mode also yields to focusable containers and role=button, not the canvas', () => {
  const attrs = (map) => ({ getAttribute: (n) => (n in map ? map[n] : null) });
  const strict = { includeButtons: true };
  strictEqual(isEditableTarget({ target: el('DIV', attrs({ tabindex: '0' })) }, strict), true);
  strictEqual(isEditableTarget({ target: el('DIV', attrs({ tabindex: '-1' })) }, strict), true);
  strictEqual(isEditableTarget({ target: el('SPAN', attrs({ role: 'button' })) }, strict), true);
  strictEqual(isEditableTarget({ target: el('CANVAS', attrs({ tabindex: '0' })) }, strict), false);
  strictEqual(isEditableTarget({ target: el('DIV', attrs({ tabindex: '0' })) }), false, 'default scope unchanged');
});
