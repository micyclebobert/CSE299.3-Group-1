import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { walkthroughSetup } from '../../../src/ui/learn/walkthroughSetup.js';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';
import { bellApp } from '../../helpers/analysisFixtures.js';
import { Selection } from '../../../src/editor/Selection.js';
import { makeEl } from '../../helpers/fakeDom.js';

const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } }; };

function setup(defs) {
  const renders = [];
  const app = bellApp({ getTotalSteps: () => 2, getCurrentStep: () => 2, hasInspector: () => true, getSelection: () => Selection.empty(), onRender: (cb) => renders.push(cb) });
  const calls = [];
  const commands = new CommandRegistry();
  const body = makeEl('body');
  const doc = { createElement: makeEl, body, querySelector: () => null, defaultView: null };
  const api = walkthroughSetup(app, { commands, defs, doc, storage: memory(), showWelcome: () => calls.push('welcome'), showDocument: () => calls.push('document') });
  return { api, renders, calls, commands, body };
}

const defs = [{ id: 'a', title: 'Alpha', description: 'd', summary: 's', steps: [
  { title: 'one', body: 'b', check: (ctx) => ctx.numQubits === 2 }, { title: 'two', body: 'b', check: () => false },
] }];

test('opening shows the document, starts the card and advances when a render satisfies the check', () => {
  const { api, renders, calls, body } = setup(defs);
  strictEqual(api.open('missing'), false);
  strictEqual(api.open('a'), true);
  deepStrictEqual(calls, ['document']);
  strictEqual(body.children[1].style.display, 'block');
  renders[0]();
  strictEqual(api.list()[0].progress.index, 0);
  const next = body.children[1].all('button').find((b) => b.textContent === 'Next');
  strictEqual(next.disabled, false);
  next.fire('click');
  strictEqual(api.list()[0].progress.index, 1);
});

test('Next stays disabled while the check fails; Skip moves on; Show me runs the step action; final steps jump to the end', () => {
  const log = [];
  const gated = [{ id: 'g', title: 'G', summary: 's', steps: [
    { title: 'one', body: 'b', check: () => false, show: (app, ui) => log.push(['show', typeof app.runToEnd, typeof ui.showTab]) },
    { title: 'two', body: 'b', final: true, check: () => false },
  ] }];
  const renders = [];
  const app = bellApp({ getTotalSteps: () => 2, getCurrentStep: () => 2, hasInspector: () => true, getSelection: () => Selection.empty(), onRender: (cb) => renders.push(cb), runToEnd: () => log.push('end') });
  const body = makeEl('body');
  const api = walkthroughSetup(app, { commands: new CommandRegistry(), defs: gated, doc: { createElement: makeEl, body, querySelector: () => null, defaultView: null }, storage: memory() });
  api.open('g');
  const button = (label) => body.children[1].all('button').find((b) => b.textContent === label);
  strictEqual(button('Next').disabled, true);
  button('Next').fire('click');
  strictEqual(api.list()[0].progress.index, 0);
  button('Show me').fire('click');
  deepStrictEqual(log, [['show', 'function', 'function']]);
  button('Skip').fire('click');
  strictEqual(api.list()[0].progress.index, 1);
  deepStrictEqual(log.slice(1), ['end']);
});

test('renders do nothing before a walkthrough is open or after it is closed', () => {
  const { api, renders } = setup(defs);
  renders[0]();
  strictEqual(api.list()[0].progress.index, 0);
  api.open('a');
  api.close();
  renders[0]();
  strictEqual(api.list()[0].progress.index, 0);
});

test('Help commands: the umbrella opens Welcome, one command per walkthrough starts it', () => {
  const { commands, calls, api } = setup(defs);
  commands.run('help.walkthrough');
  commands.run('help.walkthrough.a');
  deepStrictEqual(calls, ['welcome', 'document']);
  strictEqual(commands.get('help.walkthrough.a').title, 'Help: Start Walkthrough: Alpha');
  strictEqual(api.list().length, 1);
});
