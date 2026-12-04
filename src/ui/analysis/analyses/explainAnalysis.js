// =============================================================================
// src/ui/analysis/analyses/explainAnalysis.js
// -----------------------------------------------------------------------------
// Local, template-based "Explain": one line per column in scope with the gates
// in words (from ctx.app.gateInfo), the state AFTER that column, plus phase changes
// and entanglement created/destroyed (columnEffects.js). Each column reads its own
// step, never the final state. Needs no AI.
// =============================================================================

import { flattenCircuit } from '../../../circuit/Flatten.js';
import { columnGroups, scopedGroups, stateAfter, describeState, buffers } from '../_analysisSupport.js';
import { gateSentence } from '../gateSentence.js';
import { columnEffects } from '../columnEffects.js';

function columnLabel(group, repeated, app = null) {
  if (!repeated) return `Column ${group.column + 1}`;
  const where = app?.describeStep ? app.describeStep(group.step) : `step ${group.step}`;
  return `Column ${group.column + 1}, ${where}`;
}

export const explainAnalysis = Object.freeze({
  id: 'explain',
  title: 'Explain',
  description: 'Describe each column in scope in words with the state after it, including phase and entanglement changes. Computed locally, no AI',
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
      const after = stateAfter(app, g.step);
      const before = stateAfter(app, g.step - 1);
      const effects = after && before ? columnEffects(buffers(before), buffers(after), after.numQubits()) : [];
      const extra = effects.length ? `; ${effects.join('; ')}` : '';
      return `${columnLabel(g, repeated, app)}: ${words} → state becomes ${describeState(after)}${extra}`;
    });
    const last = groups[groups.length - 1];
    const restricted = scope.rows.length < scope.numQubits;
    return {
      summary: `${groups.length} column${groups.length === 1 ? '' : 's'} explained. After ${columnLabel(last, repeated, app).toLowerCase()} the state is ${describeState(stateAfter(app, last.step))}.`,
      sections: [{ heading: 'Column by column', items }],
      highlights: { rows: restricted ? [...scope.rows] : [], columns: groups.map((g) => g.column) },
    };
  },
});
