// =============================================================================
// src/ui/analysis/analyses/verifyAnalysis.js
// -----------------------------------------------------------------------------
// "Verify": compares the state at the scope's step with textbook states (Bell
// Φ+, GHZ, QFT basis states, computational basis states) from the injected
// analytic table. Reports a match, the closest candidate or none.
// =============================================================================

import { buffers, stateAfter } from '../analysisSupport.js';
import { verifyCandidates } from '../verifyCandidates.js';

const MATCH = 1 - 1e-9;
const NEAR = 0.5;

export const verifyAnalysis = Object.freeze({
  id: 'verify',
  title: 'Verify',
  needsAI: false,
  applicable: (scope, ctx) => !!ctx.analytic && !!ctx.app,
  async run(scope, ctx) {
    const state = stateAfter(ctx.app, scope.step);
    if (!state) return { status: 'error', summary: 'No simulated state is available yet.' };
    const { re, im } = buffers(state);
    const ranked = verifyCandidates(re, im, state.numQubits(), ctx.analytic);
    const where = scope.step === 0 ? 'the initial state' : `the state after step ${scope.step}`;
    const best = ranked[0];
    if (best && best.fidelity >= MATCH) return { summary: `Matches ${best.name} ✓`, sections: [{ heading: 'Checked', text: `${where} against ${ranked.length} known states.` }] };
    const near = ranked.filter((c) => c.fidelity >= NEAR).slice(0, 3);
    if (near.length) {
      return {
        summary: `${where[0].toUpperCase()}${where.slice(1)} is not a known state. Closest: ${near[0].name} (overlap ${(near[0].fidelity * 100).toFixed(1)}%).`,
        sections: [{ heading: 'Closest matches', items: near.map((c) => `${c.name}: overlap ${(c.fidelity * 100).toFixed(1)}%`) }],
      };
    }
    return { summary: `No known state matches ${where}.` };
  },
});
