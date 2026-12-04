// =============================================================================
// src/ui/analysis/analyses/verifyAnalysis.js
// -----------------------------------------------------------------------------
// "Verify": compares the state at the scope's step with textbook states (Bell
// Φ+, GHZ, QFT basis states, computational basis states) from the injected
// analytic table. Reports a match, or the nearest candidate with its fidelity
// |<psi|phi>|^2, why it differs and the rows that differ (highlighted).
// =============================================================================

import { buffers, stateAfter } from '../_analysisSupport.js';
import { verifyCandidates } from '../verifyCandidates.js';
import { explainDifference, expectedState } from '../_verifyDifference.js';

const MATCH = 1 - 1e-9;
const NEAR = 0.5;

export const verifyAnalysis = Object.freeze({
  id: 'verify',
  title: 'Verify',
  description: 'Compare the state at the current step with known states (Bell, GHZ, QFT, basis states) and report the match or nearest one',
  needsAI: false,
  applicable: (scope, ctx) => !!ctx.analytic && !!ctx.app,
  async run(scope, ctx) {
    const state = stateAfter(ctx.app, scope.step);
    if (!state) return { status: 'error', summary: 'No simulated state is available yet.' };
    const { re, im } = buffers(state);
    const ranked = verifyCandidates(re, im, state.numQubits(), ctx.analytic);
    const where = scope.step === 0 ? 'the initial state' : `the state ${ctx.app.describeStep?.(scope.step) ?? `after step ${scope.step}`}`;
    const best = ranked[0];
    if (best && best.fidelity >= MATCH) return { summary: `Matches ${best.name} ✓`, sections: [{ heading: 'Checked', text: `${where} against ${ranked.length} known states.` }] };
    if (!best) return { summary: `No reference states are available to compare ${where} with (${state.numQubits()} qubits).` };
    const why = explainDifference({ re, im }, expectedState(best, re.length), state.numQubits());
    const fid = `fidelity |⟨ψ|φ⟩|² = ${(best.fidelity * 100).toFixed(1)}%`;
    const near = ranked.filter((c) => c.fidelity >= NEAR).slice(0, 3);
    return {
      summary: `${where[0].toUpperCase()}${where.slice(1)} does not match a known state. Nearest: ${best.name} (${fid}).`,
      sections: [
        { heading: 'Nearest reference', text: `${best.name}: ${fid}. ${why.text}` },
        ...(near.length > 1 ? [{ heading: 'Other close matches', items: near.slice(1).map((c) => `${c.name}: fidelity ${(c.fidelity * 100).toFixed(1)}%`) }] : []),
      ],
      highlights: { rows: why.rows, columns: [] },
    };
  },
});
