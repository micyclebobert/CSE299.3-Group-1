// =============================================================================
// src/ui/analysis/analyses/explainAnalysis.js
// -----------------------------------------------------------------------------
// Local, template-based "Explain": one line per column in scope with the gates
// in words (from ctx.app.gateInfo) and the state AFTER that column (each column
// reads its own step, never the final state). Needs no AI.
// =============================================================================

import { flattenCircuit } from '../../../circuit/Flatten.js';
import { columnGroups, scopedGroups, stateAfter, describeState } from '../analysisSupport.js';
import { gateSentence } from '../gateSentence.js';

export function columnLabel(group, repeated) {
  return repeated ? `Column ${group.column + 1} (step ${group.step})` : `Column ${group.column + 1}`;
}

export const explainAnalysis = Object.freeze({
  id: 'explain',
  title: 'Explain',
  needsAI: false,
  applicable: (scope, ctx) => scope.numColumns > 0 && !!ctx.app,
  async run(scope, ctx) {
    const app = ctx.app;
    const all = columnGroups(flattenCircuit(app.currentCircuit));
    const groups = scopedGroups(all, scope);
    if (!groups.length) return { summary: 'Nothing to explain: no gates in this scope.' };
    const repeated = all.length !== app.currentCircuit.columns.filter((c) => c.gates.length).length;
    const items = groups.map((g) => {
      const words = g.instructions.map((i) => gateSentence(i, app.gateInfo)).join('; ');
      return `${columnLabel(g, repeated)}: ${words} → state becomes ${describeState(stateAfter(app, g.step))}`;
    });
    const last = groups[groups.length - 1];
    const restricted = scope.rows.length < scope.numQubits;
    return {
      summary: `${groups.length} column${groups.length === 1 ? '' : 's'} explained. After ${columnLabel(last, repeated).toLowerCase()} the state is ${describeState(stateAfter(app, last.step))}.`,
      sections: [{ heading: 'Column by column', items }],
      highlights: { rows: restricted ? [...scope.rows] : [], columns: groups.map((g) => g.column) },
    };
  },
});
