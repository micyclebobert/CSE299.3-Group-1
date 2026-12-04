import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';
import { registerLearnCommands } from '../../../src/ui/commands/registerLearnCommands.js';

const ex = (id) => ({ id, title: `Title ${id}` });

test('registers Help: Welcome, back (only inside a subcircuit) and one command per example', () => {
  const r = new CommandRegistry();
  const calls = [];
  const docTabs = { depth: 0, openWelcome: () => calls.push('welcome'), back: () => calls.push('back') };
  const sidebar = { select: (id) => calls.push(['view', id]) };
  registerLearnCommands(r, { docTabs, examples: [ex('a'), ex('b')], openExample: (e) => calls.push(['open', e.id]), sidebar, showPanel: (id) => calls.push(['panel', id]) });
  r.run('help.welcome');
  r.run('view.sidebar.examples');
  r.run('examples.open.b');
  strictEqual(r.get('examples.open.a').title, 'Open Example: Title a');
  strictEqual(r.isEnabled('doc.back'), false);
  docTabs.depth = 1;
  r.run('doc.back');
  deepStrictEqual(calls, ['welcome', ['panel', 'left'], ['view', 'examples'], ['open', 'b'], 'back']);
});

test('without examples only the help and back commands exist', () => {
  const r = new CommandRegistry();
  registerLearnCommands(r, { docTabs: { depth: 0 }, examples: [], openExample() {}, sidebar: {}, showPanel() {} });
  strictEqual(r.has('help.welcome'), true);
  strictEqual(r.has('view.sidebar.examples'), false);
});
