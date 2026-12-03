// =============================================================================
// src/circuit/Flatten.js
// -----------------------------------------------------------------------------
// MEMBER 3 — Dual-Layer Circuit Flattening Pipeline
//
// Layer 1: flattenCircuit(circuit) -> Instruction[]
//   Walks columns left-to-right, emitting one canonical instruction per gate.
//   All gates of one top-level column share one virtualColumn; subcircuit
//   boxes are inlined (rows shifted to the box position) and widen the column
//   to the length of their inner schedule. Empty columns consume no step.
//
// Layer 2: scheduleColumns(instructions) -> ExecutionColumn[]
//   Buckets instructions sharing the same virtualColumn into contiguous
//   execution batches, sorted ascending by virtualColumn.
//
// Instruction shape (key order is significant):
//   {
//     gateId: "H",
//     target: 0,
//     target2: undefined, // second target for two-target gates (e.g. SWAP)
//     thetaRad: undefined, // rotation angle for parameterized gates
//     controls: [{ row: 1, on: true }],
//     column: 2,        // top-level editor column index
//     virtualColumn: 3, // subcircuit-expanded execution column index
//     subcircuit: undefined // "Grover/Oracle" nesting path when inlined from a box
//   }
// =============================================================================

import { Gate, GateColumn } from './GateColumn.js';
import { Circuit } from './Circuit.js';

// ---------------------------------------------------------------------------
// Layer 1 — Canonical 1D Flattening
// ---------------------------------------------------------------------------

/**
 * Flatten a Circuit into a 1D array of canonical Instruction objects.
 * Gates are emitted in left-to-right column, top-to-bottom row order.
 * Each instruction carries both its top-level `column` index and its
 * `virtualColumn` (execution position after subcircuit expansion).
 *
 * @param {Circuit} circuit
 * @returns {Instruction[]}
 */
export function flattenCircuit(circuit) {
  if (!(circuit instanceof Circuit)) {
    throw new TypeError(
      `flattenCircuit expects a Circuit instance, got: ${
        circuit && circuit.constructor && circuit.constructor.name
      }`
    );
  }
  return expand(circuit, circuit.subcircuits, 0, undefined, 0, undefined).instructions;
}

// Backstop for the cycle check Circuit already performs at construction.
const MAX_SUBCIRCUIT_DEPTH = 32;

/**
 * Expand `circuit` into instructions with virtualColumn relative to 0.
 * Each non-empty column consumes one virtual column, widened to the longest
 * subcircuit schedule among the boxes it holds. `outerColumn` is the
 * top-level column every inner instruction reports (undefined at top level).
 */
function expand(circuit, table, rowShift, path, depth, outerColumn) {
  if (depth > MAX_SUBCIRCUIT_DEPTH) {
    throw new Error(`Subcircuit nesting deeper than ${MAX_SUBCIRCUIT_DEPTH} levels`);
  }
  const instructions = [];
  let virtualColumn = 0;

  for (let colIdx = 0; colIdx < circuit.columns.length; colIdx++) {
    const column = circuit.columns[colIdx];
    if (!(column instanceof GateColumn)) {
      throw new TypeError(`Column ${colIdx} is not a GateColumn instance`);
    }
    const topColumn = outerColumn === undefined ? colIdx : outerColumn;
    let width = 1;

    for (const gate of column.gates) {
      if (!(gate instanceof Gate)) {
        throw new TypeError(`Column ${colIdx} contains a non-Gate element`);
      }
      if (gate.subcircuit !== undefined) {
        const definition = table[gate.subcircuit];
        if (!definition) {
          throw new Error(`Subcircuit '${gate.subcircuit}' is not defined`);
        }
        const inner = expand(
          definition,
          table,
          rowShift + gate.target,
          path === undefined ? gate.subcircuit : `${path}/${gate.subcircuit}`,
          depth + 1,
          topColumn
        );
        for (const instr of inner.instructions) {
          instructions.push({ ...instr, virtualColumn: virtualColumn + instr.virtualColumn });
        }
        width = Math.max(width, inner.width);
      } else {
        instructions.push({
          gateId: gate.name,
          target: gate.target + rowShift,
          target2: gate.target2 === undefined ? undefined : gate.target2 + rowShift,
          thetaRad: gate.thetaRad,
          controls: gate.controls.map((c) => ({ row: c.row + rowShift, on: c.on })),
          column: topColumn,
          virtualColumn,
          subcircuit: path,
        });
      }
    }

    if (column.gates.length > 0) virtualColumn += width;
  }

  return { instructions, width: virtualColumn };
}

// ---------------------------------------------------------------------------
// Layer 2 — Schedule Projection
// ---------------------------------------------------------------------------

/**
 * Group flat instructions sharing the same virtualColumn into contiguous
 * execution batches, sorted ascending by virtualColumn.
 *
 * @param {Instruction[]} instructions
 * @returns {ExecutionColumn[]}
 */
export function scheduleColumns(instructions) {
  if (!Array.isArray(instructions)) {
    throw new TypeError(
      `scheduleColumns expects an array of instructions, got: ${typeof instructions}`
    );
  }

  const buckets = new Map();

  for (const instr of instructions) {
    const key = Number.isInteger(instr.virtualColumn)
      ? instr.virtualColumn
      : NaN;
    if (!Number.isFinite(key)) {
      throw new TypeError(
        `Instruction missing valid virtualColumn: ${JSON.stringify(instr)}`
      );
    }
    if (!buckets.has(key)) {
      buckets.set(key, []);
    }
    buckets.get(key).push(instr);
  }

  const executionColumns = [];
  for (const [virtualColumn, instrs] of [...buckets.entries()].sort(
    (a, b) => a[0] - b[0]
  )) {
    executionColumns.push({
      virtualColumn,
      instructions: instrs,
    });
  }

  return executionColumns;
}

/**
 * Primary export matching the base filename (Flatten.js -> Flatten).
 * Static facade over flattenCircuit/scheduleColumns.
 */
export class Flatten {
  /**
   * Flatten a Circuit into a 1D array of canonical Instruction objects.
   * @param {Circuit} circuit
   * @returns {Instruction[]}
   */
  static flattenCircuit(circuit) {
    return flattenCircuit(circuit);
  }

  /**
   * Group flat instructions sharing the same virtualColumn into execution batches.
   * @param {Instruction[]} instructions
   * @returns {ExecutionColumn[]}
   */
  static scheduleColumns(instructions) {
    return scheduleColumns(instructions);
  }
}
