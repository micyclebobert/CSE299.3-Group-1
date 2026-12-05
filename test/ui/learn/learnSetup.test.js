import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';
import { SidebarViews } from '../../../src/ui/sidebar/SidebarViews.js';
import { learnSetup } from '../../../src/ui/learn/learnSetup.js';
import { fakeDoc, makeEl, byClass } from '../../helpers/fakeDom.js';

const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } }; };
const example = { id: 'bell', title: 'Bell', description: 'd', note: 'Watch the pair.', tags: ['t'], numQubits: 2 };

function setup({ storage = memory(), examples = [example], onWelcomeChange } = {}) {
  const changeHandlers = [];
  const app = { documentEpoch: 1, onChange(h) { changeHandlers.push(h); } };
  const opened = [];
  const refreshed = [];
  const library = {
    documentInfo: () => ({ name: 'Untitled', dirty: false }), listItems: () => ['sub'], listCircuits: () => [{ name: 'newest' }, { name: 'older' }, { name: 'oldest' }],
    openCircuit: async (n) => { opened.push(n); },
    openExample: async () => true, newCircuit: async () => {}, open: async () => {},
    guardUnsaved: async () => true, restore: () => true,
  };
  const sidebar = new SidebarViews();
  sidebar.register({ id: 'gates' });
  const commands = new CommandRegistry();
  const els = { strip: makeEl('div'), breadcrumb: makeEl('span'), back: makeEl('button'), welcome: makeEl('div'), examples: makeEl('div') };
  els.welcome.classList = { toggle: (c, on) => { els.welcome.active = on; }, contains: () => els.welcome.active === true };
  const learn = learnSetup(app, { commands, library, examples, doc: fakeDoc(), storage, sidebar, showPanel() {}, details: () => ({ refresh: (f) => refreshed.push(f) }), els, onWelcomeChange });
  return { learn, app, sidebar, commands, els, refreshed, changeHandlers, opened };
}

test('registers the Examples view and shows Welcome on first visit', () => {
  const s = setup();
  deepStrictEqual(s.sidebar.list().map((v) => v.id), ['gates', 'examples']);
  strictEqual(s.els.welcome.active, true);
  strictEqual(s.learn.docTabs.welcomeOpen, true);
});

test('onWelcomeChange fires only when Welcome is entered or left, not on every redraw', () => {
  const changes = [];
  const s = setup({ onWelcomeChange: (on) => changes.push(on) });
  // Welcome opens on first visit: one entry, no repeat from the redraw that follows.
  deepStrictEqual(changes, [true]);
  s.learn.docTabs.render();
  deepStrictEqual(changes, [true]);
  s.learn.docTabs.showDocument();
  deepStrictEqual(changes, [true, false]);
  s.learn.docTabs.render();
  s.learn.docTabs.showDocument();
  deepStrictEqual(changes, [true, false]);
  s.learn.docTabs.openWelcome();
  deepStrictEqual(changes, [true, false, true]);
});

test('Show on startup off closes Welcome, and Help: Welcome reopens it', () => {
  const storage = memory();
  storage.setItem('simqc.welcome.startup.v1', '0');
  const s = setup({ storage });
  strictEqual(s.learn.docTabs.welcomeOpen, false);
  s.commands.run('help.welcome');
  strictEqual(s.learn.docTabs.welcomeOpen, true);
});

test('opening an example records its note until the document is replaced', async () => {
  const s = setup();
  strictEqual(s.learn.note(), '');
  strictEqual(await s.learn.openExample(example), true);
  strictEqual(s.learn.note(), 'Watch the pair.');
  deepStrictEqual(s.refreshed, [true]);
  s.app.documentEpoch += 1;
  strictEqual(s.learn.note(), '');
});

test('without examples there is no Examples view', () => {
  const s = setup({ examples: [] });
  strictEqual(s.sidebar.list().length, 1);
  strictEqual(s.learn.examplesView, null);
});

test('Welcome recent list shows saved circuits newest first and opens them by name', async () => {
  const s = setup();
  s.learn.welcome.render();
  const links = byClass(s.els.welcome, 'welcome-link');
  deepStrictEqual(links.map((l) => l.textContent), ['newest', 'older', 'oldest']);
  links[1].fire('click');
  deepStrictEqual(s.opened, ['older']);
});

test('a whole-document replacement that leaves the parent stack alone clears it', async () => {
  const s = setup();
  const tabs = s.learn.docTabs;
  tabs.documentOpened('child', { name: 'Main', json: '{}' });
  strictEqual(tabs.depth, 1);
  s.app.documentEpoch += 1;
  s.changeHandlers.forEach((h) => h());
  await Promise.resolve();
  strictEqual(tabs.depth, 0);
});

test('library child navigation keeps the stack across the epoch bump', async () => {
  const s = setup();
  const tabs = s.learn.docTabs;
  tabs.documentOpened('child', { name: 'A', json: '{}' });
  s.app.documentEpoch += 1;
  s.changeHandlers.forEach((h) => h());
  tabs.documentOpened('child', { name: 'B', json: '{}' });
  await Promise.resolve();
  strictEqual(tabs.depth, 2);
});
