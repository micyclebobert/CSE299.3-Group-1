import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { insightsSetup } from '../../../src/ui/shell/insightsSetup.js';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';
import { Selection } from '../../../src/editor/Selection.js';
import { analytic } from '../../../src/sim/analytic.js';
import { IOAnalyzer } from '../../../src/ai/IOAnalyzer.js';
import { fakeDoc, byClass } from '../../helpers/fakeDom.js';
import { bellApp } from '../../helpers/analysisFixtures.js';

const doc = fakeDoc();
const tick = () => new Promise((r) => setTimeout(r, 0));

function make({ ai = null, providerStatus = null } = {}) {
  const renders = [];
  const sought = [];
  let selection = Selection.empty();
  const app = bellApp({
    getSelection: () => selection, getCurrentStep: () => 2, onRender: (cb) => renders.push(cb), setStatus() {}, setHighlights() {},
    seekDebugger: (s) => sought.push(s), applyCircuit() {}, draw() {},
  });
  const commands = new CommandRegistry();
  const shown = [];
  const root = doc.createElement('div');
  const parts = insightsSetup(app, { commands, rootEl: root, doc, ai, providerStatus, analytic, showTab: () => shown.push(1) });
  return { app, commands, parts, shown, sought, root, renders, setSelection: (s) => { selection = s; } };
}

test('registers every analysis as an Analyze command and the AI status command', () => {
  const { commands } = make();
  for (const id of ['explain', 'explainAI', 'influence', 'findStep', 'verify', 'generate']) ok(commands.has(`analyze.${id}`), id);
  ok(commands.has('ai.refreshStatus'));
  ok(commands.has('ai.manageProviders'));
});

test('without the ai leaf: status says not installed, AI analyses do not apply, local ones work', async () => {
  const { parts, commands, root } = make();
  strictEqual(parts.aiStatus.label(), 'AI: not installed');
  strictEqual(commands.isEnabled('ai.refreshStatus', {}), false);
  strictEqual(commands.isEnabled('ai.manageProviders', {}), false);
  strictEqual(commands.isEnabled('analyze.explainAI', {}), false);
  strictEqual(commands.isEnabled('analyze.generate', {}), false);
  strictEqual(commands.isEnabled('analyze.explain', {}), true);
  strictEqual(commands.isEnabled('analyze.verify', {}), true);
  strictEqual(byClass(root, 'insights-ai')[0].style.display, 'none');
  const ids = parts.panel.actions.children.map((b) => b.dataset.analysis);
  deepStrictEqual(ids, ['explain', 'findStep', 'verify']);
});

test('running a command reveals the tab and adds a result card', async () => {
  const { commands, shown, parts, setSelection } = make();
  commands.run('analyze.explain', {});
  await tick();
  strictEqual(shown.length, 1);
  strictEqual(parts.panel.entries.length, 1);
  ok(parts.panel.entries[0].card.result.summary.includes('columns explained'));
  commands.run('analyze.verify', {});
  await tick();
  strictEqual(parts.panel.entries[0].card.result.summary, 'Matches the Bell state Φ+ ✓');
  setSelection(Selection.ofRows(0));
  commands.run('analyze.explain', {});
  await tick();
  strictEqual(parts.panel.entries[0].scope.rows.length, 1);
});

test('Find step where… uses the condition form and Go to step seeks the debugger', async () => {
  const { commands, parts, sought } = make();
  commands.run('analyze.findStep', {});
  await tick();
  const form = parts.panel.conditionHost.children[0];
  form.children.find((c) => c.className === 'condition-apply').fire('click');
  await tick();
  const card = parts.panel.entries[0].card;
  ok(card.result.summary.includes('first holds after column 2 (step 2/2)'), card.result.summary);
  card.result.actions[0].run();
  deepStrictEqual(sought, [2]);
});

test('with an ai bundle the probe runs lazily, enabling AI analyses once online', async () => {
  const providerStatus = { DEFAULT_MODEL: 'm:1', probe: async () => ({ online: true, models: ['m:1'] }) };
  const ai = { IOAnalyzer, Explainer: class {}, SparseSummary: {}, AIBuilder: {} };
  const { parts, commands, renders } = make({ ai, providerStatus });
  ok(renders.length >= 1, 'panel refreshes on render');
  await tick();
  strictEqual(parts.aiStatus.label(), 'AI: online (m:1)');
  strictEqual(commands.isEnabled('ai.refreshStatus', {}), true);
  strictEqual(parts.ctx.getModel(), 'm:1');
  deepStrictEqual(Object.keys(parts.ctx.getProvider()).sort(), ['apiKey', 'baseUrl', 'kind']);
  strictEqual(parts.ctx.getProvider().kind, 'ollama');
  strictEqual(commands.isEnabled('analyze.explainAI', {}), true);
});

test('Manage Providers shows the tab and opens the manager', () => {
  const providerStatus = { DEFAULT_MODEL: 'm:1', probe: async () => ({ online: true, models: ['m:1'] }) };
  const ai = { IOAnalyzer, Explainer: class {}, SparseSummary: {}, AIBuilder: {} };
  const { parts, commands, shown } = make({ ai, providerStatus });
  strictEqual(parts.panel.manager.isOpen(), false);
  commands.run('ai.manageProviders', {});
  strictEqual(shown.length, 1);
  strictEqual(parts.panel.manager.isOpen(), true);
});
