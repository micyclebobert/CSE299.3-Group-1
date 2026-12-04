// =============================================================================
// src/ui/panel/InsightsPanel.js
// -----------------------------------------------------------------------------
// The unified Insights tab: a toolbar (scope chip, one button per applicable
// analysis, prompt box for "Generate circuit", AI status chip and model picker)
// above a newest-first list of ResultCards. Analyses come from the injected
// AnalysisRegistry; the scope is the canvas selection ("Whole circuit" when
// empty). Hovering a card asks the controller to highlight its rows/columns.
// =============================================================================

import { Scope } from '../analysis/Scope.js';
import { Result } from '../analysis/Result.js';
import { resultText } from '../analysis/resultText.js';
import { ResultCard } from './ResultCard.js';
import { ConditionBuilder } from './ConditionBuilder.js';

const MAX_RESULTS = 20;

export function InsightsPanel(rootEl, { registry, ctx, app, aiStatus, doc = document, copy = null }) {
  const make = (tag, className, text) => {
    const e = doc.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const toolbar = make('div', 'insights-toolbar');
  const scopeChip = make('span', 'chip insights-scope');
  scopeChip.setAttribute('aria-live', 'polite');
  const actions = make('div', 'insights-actions');
  const promptRow = make('div', 'insights-prompt-row');
  const prompt = make('input', 'insights-prompt');
  prompt.id = 'insights-prompt';
  prompt.type = 'text';
  prompt.placeholder = 'Describe a circuit, e.g. Bell state on 2 qubits';
  prompt.setAttribute('aria-label', 'Describe the circuit to generate');
  promptRow.appendChild(prompt);
  const aiRow = make('div', 'insights-ai');
  const aiChip = make('button', 'chip insights-ai-chip');
  aiChip.type = 'button';
  aiChip.id = 'insights-ai-chip';
  aiChip.addEventListener('click', () => { aiStatus.refresh(); });
  const modelSelect = make('select', 'insights-model');
  modelSelect.id = 'insights-model';
  modelSelect.setAttribute('aria-label', 'AI model');
  modelSelect.addEventListener('change', () => { aiStatus.setModel(modelSelect.value); });
  aiRow.appendChild(aiChip);
  aiRow.appendChild(modelSelect);
  const conditionHost = make('div', 'insights-condition');
  conditionHost.style.display = 'none';
  const results = make('div', 'insights-results');
  results.setAttribute('aria-live', 'polite');
  for (const e of [scopeChip, actions, promptRow, aiRow]) toolbar.appendChild(e);
  for (const e of [toolbar, conditionHost, results]) rootEl.appendChild(e);

  const entries = [];
  let signature = '';
  let pendingCondition = null;
  let builder = null;

  const currentScope = () => Scope.fromSelection(app.getSelection(), app.currentCircuit, app.getCurrentStep(), app.getTotalSteps?.(), app.describeStep?.() ?? null);
  const highlight = (h) => { if (typeof app.setHighlights === 'function') app.setHighlights(h); };
  const doCopy = copy ?? ((text) => globalThis.navigator?.clipboard?.writeText(text));

  function paintResults() {
    results.textContent = '';
    if (!entries.length) { results.appendChild(make('p', 'insights-empty muted', 'Choose an analysis above. Results appear here.')); return; }
    for (const e of entries) results.appendChild(e.card.el);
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
    const online = aiStatus.online;
    const models = aiStatus.models;
    const chosen = aiStatus.getModel();
    const next = JSON.stringify([empty, Scope.describe(scope), applicable.map((a) => a.id), online, aiStatus.label(), models, chosen, applicable.some((a) => a.id === 'generate')]);
    if (next === signature) return false;
    signature = next;
    scopeChip.textContent = Scope.describe(scope);
    actions.textContent = '';
    for (const a of applicable) {
      const b = make('button', `insights-run${a.needsAI ? ' insights-run-ai' : ''}`, a.title);
      b.type = 'button';
      b.dataset.analysis = a.id;
      b.disabled = a.needsAI && !online;
      if (b.disabled) b.title = 'Needs Ollama: click the AI chip to check the connection';
      b.addEventListener('click', () => { run(a.id); });
      actions.appendChild(b);
    }
    promptRow.style.display = applicable.some((a) => a.id === 'generate') ? '' : 'none';
    aiRow.style.display = aiStatus.installed ? '' : 'none';
    aiChip.textContent = aiStatus.label();
    aiChip.title = aiStatus.title();
    aiChip.dataset.state = aiStatus.state;
    modelSelect.textContent = '';
    for (const m of models.length ? models : [chosen]) { const o = make('option', '', m); o.value = m; modelSelect.appendChild(o); }
    modelSelect.value = chosen;
    modelSelect.disabled = !online;
    return true;
  }

  paintResults();
  refresh();
  return { refresh, run, askCondition, askPrompt, remove, entries, scopeChip, actions, results, prompt, aiChip, modelSelect, conditionHost, currentScope };
}
