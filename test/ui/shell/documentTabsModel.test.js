import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { documentTabsModel, parseParentTab, parentTabId, WELCOME_TAB, DOC_TAB } from '../../../src/ui/shell/documentTabsModel.js';

test('top level: Welcome plus the current document with a dirty dot, no breadcrumb', () => {
  const m = documentTabsModel({ welcomeOpen: true, active: WELCOME_TAB, stack: [], current: { name: 'Bell', dirty: true } });
  deepStrictEqual(m.tabs.map((t) => [t.id, t.label, t.active, t.closable, t.dirty]), [
    [WELCOME_TAB, 'Welcome', true, true, false],
    [DOC_TAB, 'Bell', false, false, true],
  ]);
  strictEqual(m.breadcrumb, '');
});

test('subcircuit edit adds a frozen parent tab, a closable child and a breadcrumb', () => {
  const m = documentTabsModel({ welcomeOpen: false, active: DOC_TAB, stack: [{ name: null }, { name: 'Mid' }], current: { name: 'Oracle', dirty: false } });
  deepStrictEqual(m.tabs.map((t) => t.label), ['Untitled', 'Mid', 'Oracle']);
  strictEqual(m.tabs[2].closable, true);
  strictEqual(m.tabs[0].closable, false);
  strictEqual(m.breadcrumb, 'Main › Mid › Oracle');
  const named = documentTabsModel({ welcomeOpen: false, active: DOC_TAB, stack: [{ name: 'Bell' }], current: { name: 'Oracle' } });
  strictEqual(named.breadcrumb, 'Bell › Oracle');
});

test('parent tab ids round-trip', () => {
  strictEqual(parseParentTab(parentTabId(3)), 3);
  strictEqual(parseParentTab('doc'), null);
});
