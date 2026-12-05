// =============================================================================
// src/ui/controller/AppControllerLayout.js
// -----------------------------------------------------------------------------
// Structural edits (rows, columns, expand / collapse of sub-circuit boxes) mixed
// into AppController. Each edit is planned by a pure planner; an edit obstructed
// by sub-circuits is applied only when the planner says it is valid, or after the
// user picked one of the planner's already-validated resolutions through the
// conflict resolver (plan -> Promise<option id | null>, see ConflictDialog.js).
// Methods return { conflict: false } / { conflict: true, reason } synchronously, or
// a Promise of that when a decision was needed.
// =============================================================================

import { Selection } from '../../editor/Selection.js';
import { planInsertColumn, planDeleteColumns, planInsertRow, planDeleteRows } from '../../editor/_structurePlans.js';
import { planSetExpanded, planSetAllExpanded } from '../../editor/_boxPlans.js';
import { gateAtCell, gridExtent, widthTable } from '../../circuit/_boxLayout.js';

const conflict = (reason) => ({ conflict: true, reason });

export const AppControllerLayout = {
  // fn(plan) -> Promise<option id | null>; null removes it (obstructed edits are then restricted).
  setConflictResolver(fn) { this._conflictResolver = typeof fn === 'function' ? fn : null; },

  _commitPlan(circuit, message, after) {
    if (circuit === this._currentCircuit || circuit.isEqualTo(this._currentCircuit)) {
      this._status(message);
      return { conflict: false };
    }
    this._setCircuit(circuit);
    if (after) after();
    this._status(message);
    this.notify();
    return { conflict: false };
  },

  // `after(chosen)` runs once the circuit changed; `chosen` is the plan or the picked option.
  _applyPlan(plan, after) {
    const run = (chosen) => (after ? () => after(chosen) : null);
    if (plan.ok) return this._commitPlan(plan.circuit, plan.message, run(plan));
    if (plan.options.length === 0 || typeof this._conflictResolver !== 'function') {
      this._status(plan.reason);
      return conflict(plan.reason);
    }
    const base = this._currentCircuit;
    const cancelled = () => {
      this._status(`${plan.title} cancelled; nothing changed.`);
      return conflict('cancelled');
    };
    return new Promise((resolve) => resolve(this._conflictResolver(plan))).then((id) => {
      const chosen = plan.options.find((o) => o.id === id);
      if (!chosen) return cancelled();
      if (this._currentCircuit !== base) {
        this._status(`${plan.title} abandoned: the circuit changed while you were deciding; nothing changed.`);
        return conflict('circuit changed');
      }
      return this._commitPlan(chosen.circuit, chosen.message, run(chosen));
    }, () => cancelled());
  },

  insertColumnAt(at) {
    const plan = planInsertColumn(this._currentCircuit, at);
    return this._applyPlan(plan, (chosen) => this.setSelection(Selection.ofColumns(chosen.at ?? at)));
  },

  deleteColumns(column0, column1 = column0) {
    return this._applyPlan(planDeleteColumns(this._currentCircuit, column0, column1), () => this.clearSelection());
  },

  insertRowAt(at) {
    const limit = this.getQubitLimitStatus(this.numQubits + 1);
    if (!limit.allowed) {
      this._status(`Qubit count ${this.numQubits + 1} exceeds browser limit of ${limit.maxQubits}.`);
      return conflict('qubit limit exceeded');
    }
    const plan = planInsertRow(this._currentCircuit, at);
    return this._applyPlan(plan, (chosen) => this.setSelection(Selection.ofRows(chosen.at ?? at)));
  },

  deleteRows(row0, row1 = row0) {
    return this._applyPlan(planDeleteRows(this._currentCircuit, row0, row1), () => this.clearSelection());
  },

  setBoxExpanded(column, row, expanded) {
    return this._applyPlan(planSetExpanded(this._currentCircuit, column, row, expanded));
  },

  // The sub-circuit box drawn at (column, row), also from any cell of its span: { gate, column (anchor), expanded } or null.
  boxAt(column, row) {
    const circuit = this._currentCircuit;
    const hit = gateAtCell(circuit.columns, widthTable(circuit.subcircuits), column, row);
    return hit && hit.gate.subcircuit !== undefined ? { gate: hit.gate, column: hit.column, expanded: hit.gate.expanded } : null;
  },

  // The box under the single selected cell (a gate or a cell of an expanded span), as { column, row, gate, expanded }.
  selectedBox() {
    const selection = this.getSelection();
    if (!selection.isSingleCell()) return null;
    const { column, row } = selection.cells[0];
    const box = this.boxAt(column, row);
    return box ? { column, row, gate: box.gate, expanded: box.expanded } : null;
  },

  toggleBoxExpanded(column, row) {
    const box = this.boxAt(column, row);
    if (!box) {
      const reason = `There is no sub-circuit at column ${column + 1}, q${row}.`;
      this._status(reason);
      return conflict(reason);
    }
    return this.setBoxExpanded(column, row, !box.expanded);
  },

  setAllBoxesExpanded(expanded) {
    return this._applyPlan(planSetAllExpanded(this._currentCircuit, expanded));
  },

  hasSubcircuitBoxes() {
    return this._currentCircuit.columns.some((c) => c.gates.some((g) => g.subcircuit !== undefined));
  },

  // Grid columns shown: stored columns, or further when an expanded box runs past them.
  gridExtent() {
    const circuit = this._currentCircuit;
    return gridExtent(circuit.columns, widthTable(circuit.subcircuits));
  },
};
