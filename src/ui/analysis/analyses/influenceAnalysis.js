// =============================================================================
// src/ui/analysis/analyses/influenceAnalysis.js
// -----------------------------------------------------------------------------
// "Influence": which rows can the selected rows (inputs) affect (outputs = all
// rows)? Uses the injected IOAnalyzer for the causal chain, and propagates
// influence gate by gate: a gate touching an influenced row spreads influence
// to every other row it touches ("q0 influences q1 via the CNOT in column 2").
// =============================================================================

import { flattenCircuit } from '../../../circuit/Flatten.js';
import { touchedRows } from '../_analysisSupport.js';

export function propagate(instructions, inputRows) {
  const influenced = new Set(inputRows);
  const edges = [];
  for (const instr of instructions) {
    const rows = touchedRows(instr);
    const source = rows.find((r) => influenced.has(r));
    if (source === undefined) continue;
    for (const r of rows) {
      if (influenced.has(r)) continue;
      influenced.add(r);
      edges.push({ from: source, to: r, gate: instr.gateId, column: instr.column });
    }
  }
  return { influenced: [...influenced].sort((a, b) => a - b), edges };
}

export const influenceAnalysis = Object.freeze({
  id: 'influence',
  title: 'Influence',
  description: 'Show which other rows the selected rows can affect through gates. Select some, but not all, rows first',
  needsAI: false,
  applicable: (scope, ctx) => !!ctx.ai?.IOAnalyzer && scope.rows.length > 0 && scope.rows.length < scope.numQubits && scope.numColumns > 0,
  async run(scope, ctx) {
    const { app, ai } = ctx;
    const instructions = flattenCircuit(app.currentCircuit);
    const inputs = [...scope.rows];
    const outputs = Array.from({ length: scope.numQubits }, (_, i) => i);
    const analysis = ai.IOAnalyzer.analyzeIO(instructions, inputs, outputs, app.getStepTrace());
    const { influenced, edges } = propagate(instructions, inputs);
    const names = inputs.map((r) => `q${r}`).join(', ');
    const reached = influenced.filter((r) => !inputs.includes(r));
    const items = edges.map((e) => `q${e.from} and q${e.to} are linked by the ${e.gate} in column ${e.column + 1}`);
    return {
      summary: reached.length ? `${names} influences ${reached.map((r) => `q${r}`).join(', ')}.` : `${names} does not influence any other row.`,
      sections: [
        { heading: 'How the influence spreads', items: items.length ? items : ['No gate connects these rows to any other row.'] },
        { heading: 'Gates in order', items: analysis.causalChain.length ? analysis.causalChain : ['(none)'], collapsed: true },
      ],
      highlights: { rows: influenced, columns: edges.map((e) => e.column) },
    };
  },
});
