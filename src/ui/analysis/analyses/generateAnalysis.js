// =============================================================================
// src/ui/analysis/analyses/generateAnalysis.js
// -----------------------------------------------------------------------------
// "Generate circuit" (AI Builder): asks ctx.askPrompt() for a description, has
// the injected AIBuilder build a circuit, and returns a PREVIEW (gate list) with
// Apply / Discard actions. Nothing touches the editor until Apply.
// =============================================================================

import { describeGate } from '../../details/_gateWords.js';

export function previewItems(circuit, infoTable) {
  const items = [];
  circuit.columns.forEach((col, i) => {
    if (!col.gates.length) return;
    items.push(`Column ${i + 1}: ${col.gates.map((g) => describeGate(g, infoTable)).join('; ')}`);
  });
  return items;
}

export const generateAnalysis = Object.freeze({
  id: 'generate',
  title: 'Generate circuit',
  description: 'Build a circuit from a text description with AI. The result is a preview; the editor changes only when you apply it',
  needsAI: true,
  applicable: (scope, ctx) => !!ctx.ai?.AIBuilder && typeof ctx.askPrompt === 'function',
  async run(scope, ctx) {
    const { app, ai } = ctx;
    const prompt = (await ctx.askPrompt())?.trim();
    if (!prompt) return null;
    const model = ctx.getModel?.();
    const provider = ctx.getProvider?.();
    const epoch = app.documentEpoch;
    const result = await ai.AIBuilder.build(prompt, app.numQubits, { provider, model });
    if (!result.ok) return { source: 'ai', status: 'error', summary: `Could not build a circuit: ${result.error}` };
    const limit = app.getQubitLimitStatus(result.circuit.numQubits);
    if (!limit.allowed) return { source: 'ai', status: 'error', summary: `That circuit needs ${result.circuit.numQubits} rows; the browser limit is ${limit.maxQubits}.` };
    const circuit = result.circuit;
    const stale = app.documentEpoch !== epoch;
    return {
      source: 'ai',
      summary: `Generated ${circuit.numQubits} rows × ${circuit.columns.length} columns for "${prompt}"${stale ? ' (the circuit changed meanwhile; applying replaces it)' : ''}. Apply replaces the current circuit.`,
      sections: [
        { heading: 'Preview', items: previewItems(circuit, app.gateInfo) },
        { heading: 'Circuit JSON', text: result.json ?? '', collapsed: true },
      ],
      actions: [
        { label: 'Apply', title: 'Replace the current circuit with this one', run: (h) => { ctx.applyCircuit?.(circuit); h?.dismiss?.(); } },
        { label: 'Discard', title: 'Close this preview and keep the current circuit', run: (h) => { h?.dismiss?.(); } },
      ],
    };
  },
});
