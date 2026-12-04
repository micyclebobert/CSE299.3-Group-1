// =============================================================================
// src/ui/analysis/analysisSupport.js
// -----------------------------------------------------------------------------
// Shared pure helpers for the analyses: group flattened instructions by
// execution step, restrict them to a Scope, read the state after a step and
// describe a state in words. Step k = state after k execution columns, so the
// group with virtualColumn vc produces the state at step vc + 1.
// =============================================================================

import { ketLabel } from '../details/ketLabel.js';
import { topOutcomes } from '../details/summaryCard.js';

export function touchedRows(instr) {
  const rows = new Set();
  if (Number.isInteger(instr.target)) rows.add(instr.target);
  if (Number.isInteger(instr.target2)) rows.add(instr.target2);
  for (const c of instr.controls ?? []) if (Number.isInteger(c.row)) rows.add(c.row);
  return [...rows].sort((a, b) => a - b);
}

// [{ vc, step, column, instructions }] in execution order.
export function columnGroups(instructions) {
  const map = new Map();
  for (const instr of instructions) {
    if (!map.has(instr.virtualColumn)) map.set(instr.virtualColumn, { vc: instr.virtualColumn, step: instr.virtualColumn + 1, column: instr.column, instructions: [] });
    map.get(instr.virtualColumn).instructions.push(instr);
  }
  return [...map.values()].sort((a, b) => a.vc - b.vc);
}

// Keeps columns inside scope.columnRange and, when rows are selected, only gates touching them.
export function scopedGroups(groups, scope) {
  const rows = new Set(scope.rows);
  const restricted = scope.rows.length < scope.numQubits;
  const out = [];
  for (const g of groups) {
    if (scope.columnRange && (g.column < scope.columnRange.from || g.column > scope.columnRange.to)) continue;
    const instructions = restricted ? g.instructions.filter((i) => touchedRows(i).some((r) => rows.has(r))) : g.instructions;
    if (instructions.length) out.push({ ...g, instructions });
  }
  return out;
}

export function stateAfter(app, step) {
  return typeof app.getStateAtStep === 'function' ? app.getStateAtStep(step) : null;
}

// Plain re[]/im[] copies of a state facade (what Condition.evaluate consumes).
export function buffers(state) {
  const size = state.size();
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  for (let i = 0; i < size; i += 1) { re[i] = state.getRe(i); im[i] = state.getIm(i); }
  return { re, im };
}

// "|00⟩ 50%, |11⟩ 50%" (+ "and N more" when the top terms leave probability out).
export function describeState(state, k = 4) {
  if (!state) return 'unknown';
  const n = state.numQubits();
  const top = topOutcomes(state, k);
  if (!top.length) return 'the zero vector';
  const total = topOutcomes(state, state.size()).length;
  const terms = top.map((t) => `${t.label} ${Math.round(t.prob * 100)}%`).join(', ');
  return total > top.length ? `${terms} and ${total - top.length} more` : terms;
}

export function basisLabel(index, numQubits) { return ketLabel(index, numQubits); }

export const analysisSupport = Object.freeze({ touchedRows, columnGroups, scopedGroups, stateAfter, buffers, describeState, basisLabel });
