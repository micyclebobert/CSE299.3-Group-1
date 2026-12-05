// =============================================================================
// src/ui/controller/AppControllerDetails.js
// -----------------------------------------------------------------------------
// Controller operations behind the Details panel, mixed into AppController:
// control polarity / add / remove, an edit "gesture" that folds a whole slider
// drag into one undo step, and the inspector-presence query.
// =============================================================================

import { cycleControlList } from '../../editor/_controlEdit.js';

export const AppControllerDetails = {
  // True when the optional inspector leaf was injected (state-dependent cards need it).
  hasInspector() { return Boolean(this._inspector); },

  // While a gesture is open edits update the circuit live but add no undo entries.
  beginGesture() { this._gesture = true; },
  endGesture() {
    if (!this._gesture) return;
    this._gesture = false;
    this._history.push(this._currentCircuit);
    this.notify();
  },
  isGestureActive() { return this._gesture === true; },

  // Sets the control on `controlRow` to a positive (on=true) or anti (on=false) control.
  setControlPolarity(column, row, controlRow, on) {
    return this._editControls(column, row, (gate) => {
      if (!gate.controls.some((c) => c.row === controlRow)) return { conflict: true, reason: `No control on row ${controlRow}.` };
      return { controls: gate.controls.map((c) => (c.row === controlRow ? { row: controlRow, on } : c)) };
    }, `Set row ${controlRow} to ${on ? 'a control' : 'an anti-control'} at column=${column}.`);
  },

  // Adds a control (or anti-control) on a free row of the gate's column.
  addControlAt(column, row, controlRow, on = true) {
    return this._editControls(column, row, (gate, used) => {
      if (controlRow < 0 || controlRow >= this.numQubits || used.has(controlRow)) {
        return { conflict: true, reason: `q${controlRow} is not free in column ${column + 1}.` };
      }
      const added = cycleControlList(gate.controls, controlRow);
      return { controls: on ? added : added.map((c) => (c.row === controlRow ? { row: controlRow, on: false } : c)) };
    }, `Added ${on ? 'a control' : 'an anti-control'} on row ${controlRow} at column=${column}.`);
  },

  removeControlAt(column, row, controlRow) {
    return this._editControls(column, row, (gate) => {
      if (!gate.controls.some((c) => c.row === controlRow)) return { conflict: true, reason: `No control on row ${controlRow}.` };
      return { controls: gate.controls.filter((c) => c.row !== controlRow) };
    }, `Removed the control on row ${controlRow} at column=${column}.`);
  },
};
