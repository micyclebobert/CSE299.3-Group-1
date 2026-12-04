import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { InsightsPanel } from '../../../src/ui/panel/InsightsPanel.js';
import { AnalysisRegistry } from '../../../src/ui/analysis/AnalysisRegistry.js';
import { AIStatus } from '../../../src/ui/panel/AIStatus.js';
import { Selection } from '../../../src/editor/Selection.js';
import { fakeDoc, byClass } from '../../helpers/fakeDom.js';
import { bellCircuit } from '../../helpers/analysisFixtures.js';

const doc = fakeDoc();

function setup({ online = false, installed = true, analyses } = {}) {
  const circuit = bellCircuit();
  const log = { highlights: [], status: [], copied: [] };
  let selection = Selection.empty();
  const app = {
    currentCircuit: circuit, numQubits: 2, getSelection: () => selection, getCurrentStep: () => 1,
    setHighlights: (h) => log.highlights.push(h), setStatus: (m) => log.status.push(m),
  };
  const ctx = { askPrompt: () => panel.askPrompt(), askCondition: () => panel.askCondition() };
  const registry = new AnalysisRegistry();
  for (const a of analyses ?? [
    { id: 'local', title: 'Local one', run: async () => ({ summary: 'done', highlights: { rows: [0], columns: [1] } }) },
    { id: 'ai', title: 'AI one', needsAI: true, run: async () => ({ source: 'ai', summary: 'ai done' }) },
    { id: 'rowsOnly', title: 'Rows only', applicable: (s) => s.rows.length < s.numQubits, run: async () => ({ summary: 'rows' }) },
  ]) registry.register(a);
  const aiStatus = new AIStatus(installed ? { probe: async () => ({ online, models: online ? ['m:1', 'm:2'] : [] }) } : null);
  const rootEl = doc.createElement('div');
  const panel = InsightsPanel(rootEl, { registry, ctx, app, aiStatus, doc, copy: (t) => { log.copied.push(t); return Promise.resolve(); } });
  return { panel, log, aiStatus, setSelection: (s) => { selection = s; }, rootEl };
}
const buttons = (panel) => panel.actions.children.map((b) => b.dataset.analysis);
const tick = () => new Promise((r) => setTimeout(r, 0));

test('scope chip reads "Whole circuit" for an empty selection and the selection otherwise', () => {
  const { panel, setSelection } = setup();
  strictEqual(panel.scopeChip.textContent, 'whole circuit, after step 1');
  setSelection(Selection.ofRows(0));
  panel.refresh();
  strictEqual(panel.scopeChip.textContent, 'row q0, after step 1');
});

test('toolbar shows only applicable analyses; AI ones are disabled while offline', async () => {
  const { panel, setSelection, aiStatus } = setup();
  deepStrictEqual(buttons(panel), ['local', 'ai']);
  strictEqual(panel.actions.children[1].disabled, true);
  setSelection(Selection.ofRows(1));
  panel.refresh();
  deepStrictEqual(buttons(panel), ['local', 'ai', 'rowsOnly']);
  aiStatus._state = 'online';
  panel.refresh();
  strictEqual(panel.actions.children[1].disabled, false);
  strictEqual(panel.refresh(), false, 'nothing changed, nothing rebuilt');
});

test('running an analysis adds a result card, newest first', async () => {
  const { panel } = setup();
  panel.actions.children[0].fire('click');
  strictEqual(byClass(panel.results, 'result-status')[0].textContent, 'Running…');
  await tick();
  strictEqual(panel.entries.length, 1);
  strictEqual(byClass(panel.results, 'result-summary')[0].textContent, 'done');
  await panel.run('rowsOnly');
  strictEqual(panel.entries.map((e) => e.id).join(), 'rowsOnly,local');
  strictEqual(byClass(panel.results, 'result-card').length, 2);
});

test('hovering a card highlights its rows/columns; dismissing clears the highlight and the card', async () => {
  const { panel, log } = setup();
  await panel.run('local');
  const card = byClass(panel.results, 'result-card')[0];
  card.fire('mouseenter');
  deepStrictEqual(log.highlights.at(-1), { rows: [0], columns: [1] });
  const dismiss = byClass(card, 'result-btn').find((b) => b.title === 'Dismiss');
  dismiss.fire('click');
  strictEqual(log.highlights.at(-1), null);
  strictEqual(panel.entries.length, 0);
  strictEqual(byClass(panel.results, 'insights-empty').length, 1);
});

test('copy writes the result text; re-run replaces the card in place', async () => {
  const { panel, log } = setup();
  await panel.run('local');
  const card = byClass(panel.results, 'result-card')[0];
  const btn = (t) => byClass(card, 'result-btn').find((b) => b.title === t);
  btn('Copy result').fire('click');
  await tick();
  ok(log.copied[0].startsWith('Local one ('));
  ok(log.status.includes('Result copied.'));
  btn('Run again').fire('click');
  await tick();
  strictEqual(panel.entries.length, 1);
});

test('a cancelled run (null) removes a new card and restores a re-run one', async () => {
  let answer = { summary: 'first' };
  const { panel } = setup({ analyses: [{ id: 'a', title: 'A', run: async () => answer }] });
  strictEqual(await panel.run('a').then((r) => r.summary), 'first');
  answer = null;
  const entry = panel.entries[0];
  await panel.run('a', entry.scope, entry);
  strictEqual(panel.entries.length, 1);
  strictEqual(entry.card.result.summary, 'first');
  strictEqual(await panel.run('a'), null);
  strictEqual(panel.entries.length, 1, 'cancelled new card removed');
  strictEqual(await panel.run('missing'), null);
});

test('askPrompt needs text; askCondition resolves with the condition or null', async () => {
  const { panel, log } = setup();
  strictEqual(await panel.askPrompt(), null);
  strictEqual(panel.prompt.focused, true);
  ok(log.status.length > 0);
  panel.prompt.value = '  bell ';
  strictEqual(await panel.askPrompt(), 'bell');
  const pending = panel.askCondition();
  strictEqual(panel.conditionHost.style.display, '');
  panel.conditionHost.children[0].children.find((c) => c.className === 'condition-apply').fire('click');
  deepStrictEqual(await pending, { kind: 'basisProb', basis: 3, op: '>', value: 0.5 });
  strictEqual(panel.conditionHost.style.display, 'none');
  const second = panel.askCondition();
  panel.conditionHost.children[0].children.find((c) => c.className === 'condition-cancel').fire('click');
  strictEqual(await second, null);
  const third = panel.askCondition();
  const fourth = panel.askCondition();
  strictEqual(await third, null, 'a newer request cancels the older one');
  panel.conditionHost.children[0].children.find((c) => c.className === 'condition-cancel').fire('click');
  strictEqual(await fourth, null);
});

test('AI chip, model list and prompt row follow the ai status', async () => {
  const on = setup({ online: true });
  strictEqual(on.panel.aiChip.textContent, 'AI: not checked');
  await on.aiStatus.refresh();
  on.panel.refresh();
  strictEqual(on.panel.aiChip.textContent, 'AI: online (m:1)');
  deepStrictEqual(on.panel.modelSelect.children.map((o) => o.value), ['m:1', 'm:2']);
  strictEqual(on.panel.modelSelect.disabled, false);
  on.panel.modelSelect.value = 'm:2';
  on.panel.modelSelect.fire('change');
  strictEqual(on.aiStatus.getModel(), 'm:2');
  on.panel.aiChip.fire('click');
  strictEqual(on.aiStatus.state, 'checking');
  const none = setup({ installed: false });
  strictEqual(none.panel.aiChip.textContent, 'AI: not installed');
  strictEqual(none.panel.aiChip.parent.style.display, 'none');
});

test('the prompt row appears only when Generate circuit applies', () => {
  const withGen = setup({ analyses: [{ id: 'generate', title: 'Generate circuit', needsAI: true, run: async () => null }] });
  strictEqual(withGen.panel.prompt.parent.style.display, '');
  const without = setup();
  strictEqual(without.panel.prompt.parent.style.display, 'none');
});
