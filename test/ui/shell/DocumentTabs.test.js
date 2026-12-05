import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { DocumentTabs } from '../../../src/ui/shell/DocumentTabs.js';
import { fakeDoc, makeEl } from '../../helpers/fakeDom.js';

function setup({ guard = true } = {}) {
  const log = [];
  const info = { name: 'Bell', dirty: false };
  const library = {
    documentInfo: () => ({ ...info }),
    guardUnsaved: async () => { log.push('guard'); return guard; },
    restore: (parent) => { log.push(['restore', parent.name]); info.name = parent.name ?? 'Untitled'; return true; },
  };
  const strip = makeEl('div');
  const breadcrumbEl = makeEl('span');
  const backEl = makeEl('button');
  const active = [];
  const tabs = DocumentTabs(strip, { doc: fakeDoc(), library, breadcrumbEl, backEl, onActivate: (a) => active.push(a) });
  const labels = () => strip.children.map((t) => t.children[0].textContent);
  return { tabs, strip, breadcrumbEl, backEl, labels, info, log, active };
}

test('starts with Welcome and the current document; closing Welcome removes its tab', () => {
  const s = setup();
  s.tabs.render();
  deepStrictEqual(s.labels(), ['Welcome', 'Bell']);
  strictEqual(s.strip.children[0].title.startsWith('Start page'), true);
  strictEqual(s.backEl.hidden, true);
  s.tabs.closeWelcome();
  deepStrictEqual(s.labels(), ['Bell']);
  s.tabs.openWelcome();
  strictEqual(s.tabs.active, 'welcome');
  strictEqual(s.active.at(-1), 'welcome');
  s.tabs.showDocument();
  strictEqual(s.active.at(-1), 'doc');
});

test('dirty dot appears on the current document tab', () => {
  const s = setup();
  s.info.dirty = true;
  s.tabs.render(true);
  const doc = s.strip.children.at(-1);
  ok(doc.children.some((c) => c.className === 'tab-dirty'));
});

test('subcircuit edit pushes the parent, shows breadcrumb and back; back restores the parent', async () => {
  const s = setup();
  s.tabs.closeWelcome();
  s.info.name = 'Oracle';
  s.tabs.documentOpened('child', { name: 'Bell', json: '{}' });
  deepStrictEqual(s.labels(), ['Bell', 'Oracle']);
  strictEqual(s.breadcrumbEl.textContent, 'Bell › Oracle');
  strictEqual(s.backEl.hidden, false);
  strictEqual(s.tabs.depth, 1);
  await s.tabs.back();
  deepStrictEqual(s.log, ['guard', ['restore', 'Bell']]);
  strictEqual(s.tabs.depth, 0);
  strictEqual(s.breadcrumbEl.textContent, '');
  deepStrictEqual(s.labels(), ['Bell']);
});

test('closing the child tab via its x returns to the parent; a cancelled guard stays', async () => {
  const s = setup({ guard: false });
  s.tabs.documentOpened('child', { name: 'Bell', json: '{}' });
  const close = { dataset: { close: 'doc' } };
  const click = s.strip.handlers.click[0];
  click({ target: { closest: (sel) => (sel === '.tab-close' ? close : null) }, stopImmediatePropagation() {} });
  await new Promise((r) => setTimeout(r, 0));
  strictEqual(s.tabs.depth, 1, 'cancelled guard keeps the child open');
});

test('any other document replacement clears the stack', () => {
  const s = setup();
  s.tabs.documentOpened('child', { name: 'Bell', json: '{}' });
  s.tabs.documentOpened('replace', null);
  strictEqual(s.tabs.depth, 0);
});

test('a cancelled pop re-renders the strip so the live document tab is active again', async () => {
  const s = setup({ guard: false });
  s.strip.querySelectorAll = () => s.strip.children;
  s.strip.closest = () => null;
  const doc = fakeDoc();
  doc.querySelectorAll = () => [];
  const tabs = DocumentTabs(s.strip, { doc, library: { documentInfo: () => ({ name: 'Oracle', dirty: true }), guardUnsaved: async () => false, restore: () => true } });
  tabs.documentOpened('child', { name: 'Bell', json: '{}' });
  const before = s.active.length;
  const rendered = s.strip.children;
  tabs.activate('parent-0');
  await new Promise((r) => setTimeout(r, 0));
  strictEqual(tabs.depth, 1);
  strictEqual(tabs.active, 'doc');
  ok(s.strip.children !== rendered, 'strip rebuilt from the model');
  strictEqual(before, s.active.length);
});

test('arrow keys do not activate a parent tab', () => {
  const s = setup();
  const parent = { dataset: { tab: 'parent-0' }, classList: { contains: () => false }, focus() { this.focused = true; } };
  const current = { dataset: { tab: 'doc' }, classList: { contains: () => true } };
  s.strip.querySelectorAll = () => [parent, current];
  let prevented = false;
  let stopped = false;
  s.strip.handlers.keydown[0]({ key: 'ArrowRight', preventDefault() { prevented = true; }, stopImmediatePropagation() { stopped = true; } });
  strictEqual(prevented && stopped && parent.focused, true);
});

test('Home and End do not activate a parent tab', () => {
  for (const [k, which] of [['Home', 0], ['End', 1]]) {
    const s = setup();
    const parent = { dataset: { tab: 'parent-0' }, classList: { contains: () => false }, focus() { this.focused = true; } };
    const current = { dataset: { tab: 'doc' }, classList: { contains: () => true }, focus() { this.focused = true; } };
    const list = which === 0 ? [parent, current] : [current, parent];
    s.strip.querySelectorAll = () => list;
    let prevented = false;
    let stopped = false;
    s.strip.handlers.keydown[0]({ key: k, preventDefault() { prevented = true; }, stopImmediatePropagation() { stopped = true; } });
    strictEqual(prevented && stopped && parent.focused, true);
  }
});

test('Home with no tabs does nothing', () => {
  const s = setup();
  s.strip.querySelectorAll = () => [];
  s.strip.handlers.keydown[0]({ key: 'Home', preventDefault() { throw new Error('x'); }, stopImmediatePropagation() {} });
});

test('parents() exposes the live stack so a definition change can update entries in place', () => {
  const s = setup();
  strictEqual(s.tabs.parents().length, 0);
  const entry = { name: null, docName: 'Main', label: 'Main', json: '{}', savedJson: null };
  s.tabs.documentOpened('child', entry);
  strictEqual(s.tabs.parents()[0], entry);
  s.tabs.parents()[0].json = 'changed';
  strictEqual(s.tabs.parents()[0].json, 'changed');
  s.tabs.documentOpened('replace', null);
  strictEqual(s.tabs.parents().length, 0);
});
