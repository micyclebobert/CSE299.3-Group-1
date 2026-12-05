// =============================================================================
// src/ui/analysis/analyses/explainAIAnalysis.js
// -----------------------------------------------------------------------------
// "Explain with AI": sends the columns in scope plus a sparse summary of the
// state after EACH column to the injected AI explainer. The prompt goes into a
// collapsed section. Needs ctx.ai.{Explainer, SparseSummary}; any AI failure
// is reported as an error (no silent template fallback).
// =============================================================================

import { flattenCircuit } from '../../../circuit/Flatten.js';
import { columnGroups, scopedGroups, stateAfter } from '../_analysisSupport.js';

export const explainAIAnalysis = Object.freeze({
  id: 'explainAI',
  title: 'Explain with AI',
  description: 'Ask the selected AI model to explain the columns in scope. Sends the gate list plus the top basis states (probability, phase) and per-row entanglement after each column; the exact prompt is shown in the result',
  needsAI: true,
  applicable: (scope, ctx) => scope.numColumns > 0 && !!ctx.app && !!ctx.ai?.Explainer && !!ctx.ai?.SparseSummary,
  async run(scope, ctx) {
    const { app, ai } = ctx;
    const groups = scopedGroups(columnGroups(flattenCircuit(app.currentCircuit)), scope);
    if (!groups.length) return { source: 'ai', summary: 'Nothing to explain: no gates in this scope.' };
    const instructions = groups.flatMap((g) => g.instructions);
    const summaries = [];
    for (const g of groups) {
      const state = stateAfter(app, g.step);
      if (state) summaries[g.vc] = ai.SparseSummary.summarize(state);
    }
    const explainer = new ai.Explainer();
    const model = ctx.getModel?.();
    const provider = ctx.getProvider?.();
    const userPrompt = typeof ai.Explainer.buildPrompt === 'function' ? ai.Explainer.buildPrompt(instructions, summaries, app.numQubits) : '';
    const systemPrompt = typeof ai.Explainer.systemPrompt === 'string' ? ai.Explainer.systemPrompt : '';
    const prompt = systemPrompt ? `[system]\n${systemPrompt}\n\n[user]\n${userPrompt}` : userPrompt;
    const text = await explainer.explain(instructions, summaries, app.numQubits, {
      provider,
      model,
      strict: true,
      cache: app.cache ?? undefined,
      canonicalJson: app.serialize(),
      stateIdentity: JSON.stringify({ v: 2, vcs: groups.map((g) => g.vc) }),
      gateDescriptions: app.gateDescriptions,
    });
    const sections = [{ heading: 'Explanation', text }];
    if (prompt) sections.push({ heading: 'Prompt sent to the model', text: prompt, collapsed: true });
    return {
      source: 'ai',
      summary: `Explained ${groups.length} column${groups.length === 1 ? '' : 's'} with ${model || 'the default model'}.`,
      sections,
      highlights: { rows: [], columns: groups.map((g) => g.column) },
    };
  },
});
