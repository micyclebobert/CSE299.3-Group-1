// =============================================================================
// src/ui/panel/InsightsPanel.js
// -----------------------------------------------------------------------------
// The unified Insights tab. Top: the AI connection bar (provider, model,
// status chip, Providers… manager). Below, two panes side by side: "Analyze"
// (scope chip, one button per applicable analysis, Find step form, result
// cards) and "Generate circuit" (prompt, Generate button, its own cards).
// Analyses come from the injected AnalysisRegistry; the scope is the canvas
// selection ("Whole circuit" when empty). Hovering a card asks the controller
// to highlight its rows/columns.
// =============================================================================

import { Scope } from '../analysis/Scope.js';
import { Result } from '../analysis/Result.js';
import { resultText } from '../analysis/resultText.js';
import { ResultCard } from './ResultCard.js';
import { ConditionBuilder } from './ConditionBuilder.js';
import { AIConnectionBar } from './AIConnectionBar.js';
import { ProviderManager } from './ProviderManager.js';
import { GeneratePane, NO_MODEL_HINT } from './GeneratePane.js';
import { elementFactory, paneShell, titled } from './_domHelpers.js';

const MAX_RESULTS = 20;
const GENERATE_ID = 'generate';

export function InsightsPanel(rootEl, { registry, ctx, app, aiStatus, doc = document, copy = null }) {
  const make = elementFactory(doc);
  const manager = ProviderManager({ doc, aiStatus });
  const bar = AIConnectionBar({ doc, aiStatus, onManage: () => { manager.toggle(); } });
  const analyzePane = paneShell(make, 'Analyze', 'insights-analyze-pane');
  const scopeChip = make('span', 'chip insights-scope');
  scopeChip.setAttribute('aria-live', 'polite');
  titled(scopeChip, 'What analyses look at: the rows and columns selected on the canvas, or the whole circuit when nothing is selected, at the current debugger step');
  const actions = make('div', 'insights-actions');
  const conditionHost = make('div', 'insights-condition');
  conditionHost.style.display = 'none';
  const results = make('div', 'insights-results');
  results.setAttribute('aria-live', 'polite');
  for (const e of [scopeChip, actions, conditionHost, results]) analyzePane.body.appendChild(e);
  const generate = GeneratePane({ doc, onGenerate: () => { run(GENERATE_ID); } });
  const panes = make('div', 'insights-panes');
  panes.appendChild(analyzePane.el);
  panes.appendChild(generate.el);
  const { prompt } = generate;
  for (const e of [bar.el, manager.el, panes]) rootEl.appendChild(e);

  const entries = [];
  let signature = '';
  let pendingCondition = null;
  let builder = null;

  const currentScope = () => Scope.fromSelection(app.getSelection(), app.currentCircuit, app.getCurrentStep(), app.getTotalSteps?.(), app.describeStep?.() ?? null);
  const highlight = (h) => { if (typeof app.setHighlights === 'function') app.setHighlights(h); };
  const doCopy = copy ?? ((text) => globalThis.navigator?.clipboard?.writeText(text));

  function paintResults() {
    results.textContent = '';
    generate.results.textContent = '';
    const mine = entries.filter((e) => e.id !== GENERATE_ID);
    const generated = entries.filter((e) => e.id === GENERATE_ID);
    if (!mine.length) results.appendChild(make('p', 'insights-empty muted', 'Choose an analysis above. Results appear here.'));
    if (!generated.length) generate.results.appendChild(make('p', 'insights-empty muted', 'Describe a circuit and press Generate. The preview appears here.'));
    for (const e of mine) results.appendChild(e.card.el);
    for (const e of generated) generate.results.appendChild(e.card.el);
  }

  function remove(entry) {
    const i = entries.indexOf(entry);
    if (i >= 0) entries.splice(i, 1);
    highlight(null);
    paintResults();
  }

  function addEntry(scope, id) {
    const entry = { id, scope, result: null, card: null };
    entry.card = ResultCard(Result.pending(id, registry.get(id)?.title ?? id), {
      doc,
      onDismiss: () => remove(entry),
      onRerun: () => { run(id, entry.scope, entry); },
      onCopy: () => { Promise.resolve(doCopy(resultText(entry.card.result))).then(() => app.setStatus?.('Result copied.'), () => app.setStatus?.('Copy failed.')); },
      onHover: highlight,
    });
    entries.unshift(entry);
    if (entries.length > MAX_RESULTS) entries.pop();
    return entry;
  }

  // Another analysis started while the Find step form was open: close the form and drop its pending card.
  function cancelCondition() {
    conditionHost.style.display = 'none';
    const done = pendingCondition;
    pendingCondition = null;
    if (done) done(null);
  }

  async function run(id, scope = currentScope(), reuse = null) {
    if (!registry.has(id)) return null;
    if (pendingCondition && id !== 'findStep') cancelCondition();
    const previous = reuse?.result ?? null;
    const entry = reuse ?? addEntry(scope, id);
    entry.card.update(Result.pending(id, registry.get(id).title, Scope.describe(scope)));
    paintResults();
    entry.card.el.scrollIntoView?.({ block: 'nearest' });
    const result = await registry.run(id, scope, ctx);
    if (!entries.includes(entry)) return result;
    if (result === null) {
      if (previous) entry.card.update(previous); else remove(entry);
      return null;
    }
    entry.result = result;
    entry.card.update(result);
    return result;
  }

  // Shows the condition form and resolves with the chosen Condition, or null if cancelled.
  function askCondition() {
    if (pendingCondition) pendingCondition(null);
    if (!builder) {
      const finish = (value) => { conditionHost.style.display = 'none'; const done = pendingCondition; pendingCondition = null; if (done) done(value); };
      builder = ConditionBuilder({ doc, getNumQubits: () => app.numQubits, onSubmit: finish, onCancel: () => finish(null) });
      conditionHost.appendChild(builder.el);
    }
    builder.reset();
    conditionHost.style.display = '';
    return new Promise((resolve) => { pendingCondition = resolve; });
  }

  // Resolves with the prompt text; an empty box takes focus and cancels the run.
  async function askPrompt() {
    const text = prompt.value.trim();
    if (!text) { prompt.focus(); app.setStatus?.('Type a circuit description first.'); return null; }
    return text;
  }

  function refresh() {
    const scope = currentScope();
    const empty = app.getSelection().isEmpty();
    const applicable = registry.applicableFor(scope, ctx);
    const canGenerate = applicable.some((a) => a.id === GENERATE_ID);
    const ready = aiStatus.ready;
    const next = JSON.stringify([empty, Scope.describe(scope), applicable.map((a) => a.id), ready, aiStatus.signature()]);
    if (next === signature) return false;
    signature = next;
    scopeChip.textContent = Scope.describe(scope);
    actions.textContent = '';
    for (const a of applicable) {
      if (a.id === GENERATE_ID) continue;
      const b = make('button', `insights-run${a.needsAI ? ' insights-run-ai' : ''}`, a.title);
      b.type = 'button';
      b.dataset.analysis = a.id;
      b.disabled = a.needsAI && !ready;
      if (b.disabled) b.title = NO_MODEL_HINT;
      else titled(b, a.description);
      b.addEventListener('click', () => { run(a.id); });
      actions.appendChild(b);
    }
    generate.update({ visible: canGenerate, ready });
    bar.update();
    manager.update();
    if (!aiStatus.installed) manager.close();
    return true;
  }

  paintResults();
  refresh();
  return {
    refresh, run, askCondition, askPrompt, remove, entries, scopeChip, actions, results, conditionHost, currentScope,
    prompt, generateButton: generate.button, generateResults: generate.results, generatePane: generate.el,
    aiChip: bar.chip, modelSelect: bar.modelSelect, providerSelect: bar.providerSelect, manageButton: bar.manageButton, bar, manager,
  };
}
