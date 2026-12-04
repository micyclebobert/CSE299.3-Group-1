// =============================================================================
// src/ui/analysis/analyses/findStepAnalysis.js
// -----------------------------------------------------------------------------
// "Find step where…": asks ctx.askCondition() for a Condition, scans the trace
// (state after step 0, 1, …) with ctx.app.getStateAtStep and reports the first
// step where it holds, with a "Go to step" action. Returns null if cancelled.
// =============================================================================

import { flattenCircuit } from '../../../circuit/Flatten.js';
import { Condition } from '../Condition.js';
import { columnGroups, stateAfter, buffers } from '../_analysisSupport.js';

export function firstStepWhere(condition, total, stateAt, numQubits) {
  for (let step = 0; step <= total; step += 1) {
    const state = stateAt(step);
    if (!state) return -1;
    const { re, im } = buffers(state);
    if (Condition.evaluate(condition, re, im, numQubits, step)) return step;
  }
  return -1;
}

export const findStepAnalysis = Object.freeze({
  id: 'findStep',
  title: 'Find step where…',
  description: 'Find the first debugger step where a condition holds, such as a basis-state probability or row entanglement, and jump there',
  needsAI: false,
  applicable: (scope, ctx) => scope.numColumns > 0 && typeof ctx.askCondition === 'function',
  async run(scope, ctx) {
    const condition = ctx.condition ?? await ctx.askCondition(scope);
    if (!condition) return null;
    const { app } = ctx;
    const label = Condition.label(condition, app.numQubits);
    const total = app.getStepTrace()?.scheduleLength ?? 0;
    const step = firstStepWhere(condition, total, (s) => stateAfter(app, s), app.numQubits);
    if (step < 0) return { summary: `"${label}" never holds in this circuit (checked steps 0 to ${total}).` };
    const describe = (s) => app.describeStep?.(s) ?? `at step ${s}`;
    const group = step > 0 ? columnGroups(flattenCircuit(app.currentCircuit)).find((g) => g.step === step) : null;
    return {
      summary: step === 0 ? `"${label}" already holds at ${describe(0)}.` : `"${label}" first holds ${describe(step)}.`,
      highlights: { rows: [], columns: group ? [group.column] : [] },
      actions: [{ label: 'Go to step', title: 'Move the debugger to this step', run: () => { ctx.goToStep?.(step); } }],
    };
  },
});
