// =============================================================================
// src/ui/analysis/columnEffects.js
// -----------------------------------------------------------------------------
// What one column does BEYOND probabilities, from the raw state before and after
// it (re[], im[]): relative amplitude phase changes (so Z, S, T, CZ, controlled
// phases and oracles do not read as "no change") and entanglement created or
// destroyed between rows (per-row linear entropy S_L before vs after, classified
// by details/purityWords.js). Global phase is ignored. Pure; ui/ only.
// =============================================================================

import { ketLabel } from '../details/ketLabel.js';
import { formatPhase } from '../details/formatComplex.js';
import { entanglementClass } from '../details/purityWords.js';
import { rowLinearEntropy } from './rowEntropy.js';

const PROB_EPS = 1e-9;
const PHASE_EPS = 1e-6;
const MAX_LISTED = 3;
const MAX_ENTROPY_ROWS = 12;
const TWO_PI = 2 * Math.PI;

const prob = (s, i) => s.re[i] * s.re[i] + s.im[i] * s.im[i];
const wrap = (a) => { const w = ((a + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI; return w <= -Math.PI + 1e-12 ? Math.PI : w; };
const list = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

// Relative phase changes per basis state, measured against the most probable surviving state.
export function phaseChanges(before, after, numQubits) {
  let ref = -1;
  for (let i = 0; i < after.re.length; i += 1) {
    if (prob(before, i) > PROB_EPS && prob(after, i) > PROB_EPS && (ref < 0 || prob(after, i) > prob(after, ref) + PROB_EPS)) ref = i;
  }
  if (ref < 0) return { groups: [], probsSame: false };
  const delta = (i) => Math.atan2(after.im[i], after.re[i]) - Math.atan2(before.im[i], before.re[i]);
  const base = delta(ref);
  const groups = [];
  let probsSame = true;
  for (let i = 0; i < after.re.length; i += 1) {
    if (Math.abs(prob(before, i) - prob(after, i)) > PROB_EPS) probsSame = false;
    if (prob(before, i) <= PROB_EPS || prob(after, i) <= PROB_EPS) continue;
    const d = wrap(delta(i) - base);
    if (Math.abs(d) < PHASE_EPS) continue;
    const hit = groups.find((g) => Math.abs(wrap(g.phase - d)) < PHASE_EPS);
    if (hit) hit.labels.push(ketLabel(i, numQubits));
    else groups.push({ phase: d, labels: [ketLabel(i, numQubits)] });
  }
  return { groups, probsSame };
}

export function phaseSentence(before, after, numQubits) {
  const { groups, probsSame } = phaseChanges(before, after, numQubits);
  if (!groups.length) return null;
  const parts = groups.slice(0, MAX_LISTED).map((g) => {
    const shown = g.labels.length > MAX_LISTED ? `${g.labels.slice(0, MAX_LISTED).join(', ')} and ${g.labels.length - MAX_LISTED} more` : list(g.labels);
    const flip = Math.abs(Math.abs(g.phase) - Math.PI) < PHASE_EPS ? ' (sign flip)' : '';
    return `${shown} ${g.labels.length === 1 ? 'picks' : 'pick'} up a phase of ${formatPhase(g.phase)}${flip}`;
  });
  const more = groups.length > MAX_LISTED ? `; ${groups.length - MAX_LISTED} more phase groups` : '';
  return `${parts.join('; ')}${more}${probsSame ? '; probabilities unchanged' : ''}`;
}

// Name of a two-qubit Bell state, or null when the state is not one.
export function bellName(state) {
  if (state.re.length !== 4) return null;
  const p = [0, 1, 2, 3].map((i) => prob(state, i));
  const same = (i, j) => (state.re[i] * state.re[j] + state.im[i] * state.im[j]) / (Math.sqrt(p[i] * p[j]) || 1);
  const tol = 1e-6;
  if (Math.abs(p[0] - 0.5) < tol && Math.abs(p[3] - 0.5) < tol) return Math.abs(same(0, 3) - 1) < tol ? 'Φ+' : Math.abs(same(0, 3) + 1) < tol ? 'Φ−' : null;
  if (Math.abs(p[1] - 0.5) < tol && Math.abs(p[2] - 0.5) < tol) return Math.abs(same(1, 2) - 1) < tol ? 'Ψ+' : Math.abs(same(1, 2) + 1) < tol ? 'Ψ−' : null;
  return null;
}

// Rows that became entangled / became unentangled across the column.
export function entanglementChanges(before, after, numQubits) {
  const made = [];
  const unmade = [];
  if (numQubits > MAX_ENTROPY_ROWS) return { made, unmade };
  for (let q = 0; q < numQubits; q += 1) {
    const was = entanglementClass(rowLinearEntropy(before.re, before.im, numQubits, q)) !== 'pure';
    const now = entanglementClass(rowLinearEntropy(after.re, after.im, numQubits, q)) !== 'pure';
    if (!was && now) made.push(q);
    else if (was && !now) unmade.push(q);
  }
  return { made, unmade };
}

export function entanglementSentence(before, after, numQubits) {
  const { made, unmade } = entanglementChanges(before, after, numQubits);
  const rows = (qs) => list(qs.map((q) => `q${q}`));
  const out = [];
  if (made.length) {
    const bell = numQubits === 2 && made.length === 2 ? bellName(after) : null;
    out.push(`${rows(made)} ${made.length === 1 ? 'is' : 'are'} now entangled${bell ? ` (Bell state ${bell})` : ''}`);
  }
  if (unmade.length) out.push(`${rows(unmade)} ${unmade.length === 1 ? 'is' : 'are'} no longer entangled`);
  return out.length ? out.join('; ') : null;
}

// Sentences for one column given the facades before and after (re[]/im[] buffers); [] when nothing extra happens.
export function columnEffects(before, after, numQubits) {
  if (!before || !after) return [];
  return [phaseSentence(before, after, numQubits), entanglementSentence(before, after, numQubits)].filter(Boolean);
}
