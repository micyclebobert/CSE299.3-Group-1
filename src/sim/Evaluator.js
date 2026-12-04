// =============================================================================
// src/sim/Evaluator.js
// -----------------------------------------------------------------------------
// Member 4 — Simulation execution engine.
//
//   evaluate(schedule, numQubits) -> StateVector
//
// Fast single-buffer execution from virtual column 0 to end with zero
// intermediate allocations. Applies each ExecutionColumn in order via
// applyColumn (stepTraceApply.js), which dispatches to the hot-path kernels.
//
// Layering: imports core/ and circuit/ only. No DOM, no gates/ folder import
// (gates are resolved via the registry injected from circuit/).
// =============================================================================

import { StateVector } from '../core/StateVector.js';
import { applyColumn } from './stepTraceApply.js';

/**
 * Execute a flattened schedule against an |0...0> initial state.
 *
 * @param {ExecutionColumn[]} schedule - output of scheduleColumns()
 * @param {number} numQubits
 * @param {{ checkNorm?: boolean }} [options] - opt-in per-gate norm check
 * @returns {StateVector}
 */
export function evaluate(schedule, numQubits, options = {}) {
  if (!Array.isArray(schedule)) {
    throw new TypeError(
      `evaluate expects an array of execution columns, got: ${typeof schedule}`,
    );
  }
  if (!Number.isInteger(numQubits) || numQubits < 1) {
    throw new TypeError(
      `evaluate expects a positive integer numQubits, got: ${String(numQubits)}`,
    );
  }

  const state = new StateVector(numQubits);
  const re = state.getRawRe();
  const im = state.getRawIm();
  const n = numQubits;
  const checkNorm = options?.checkNorm === true;

  for (let c = 0; c < schedule.length; c++) {
    applyColumn(re, im, n, schedule[c], checkNorm);
  }

  return state;
}

/**
 * Primary export matching the base filename (Evaluator.js -> Evaluator).
 * Static facade over evaluate.
 */
export class Evaluator {
  /**
   * Execute a flattened schedule against an |0...0> initial state.
   * @param {ExecutionColumn[]} schedule
   * @param {number} numQubits
   * @returns {StateVector}
   */
  static evaluate(schedule, numQubits, options = {}) {
    return evaluate(schedule, numQubits, options);
  }
}
