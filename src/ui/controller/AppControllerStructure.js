// =============================================================================
// src/ui/controller/AppControllerStructure.js
// -----------------------------------------------------------------------------
// Circuit structure methods mixed into AppController.
// =============================================================================

import { Circuit } from '../../circuit/Circuit.js';
import { flattenCircuit, scheduleColumns } from '../../circuit/Flatten.js';
import { makeStepColumnMap } from './_stepColumnMap.js';
import { StepTrace } from '../../sim/StepTrace.js';
import { Gate, GateColumn } from '../../circuit/GateColumn.js';
import { sizeTier, MAX_DENSE_QUBITS } from '../../sim/_limits.js';
import { gridExtent, widthTable } from '../../circuit/_boxLayout.js';

export const AppControllerStructure = {
  resetCircuit(numQubits = 2) {
    const limitStatus = this.getQubitLimitStatus(numQubits);
    if (!limitStatus.allowed) {
      this._status(`Qubit count ${numQubits} exceeds browser limit of ${limitStatus.maxQubits}. Circuit not created.`);
      return;
    }
    const circuit = new Circuit({ numQubits, columns: [] });
    this._setCircuit(circuit);
    this._bumpDocumentEpoch();
    this._ensureAuxFeatures(numQubits);
    this._status('')
  },
  // Posts the size advisory once per crossing of a size tier (13, 15, 20, and back to dense), not on every edit.
  _noteSize(numQubits) {
    const tier = sizeTier(numQubits);
    const previous = this._sizeTier ?? 0;
    if (tier === previous) return;
    this._sizeTier = tier;
    const size = this.getQubitLimitStatus(numQubits).size;
    if (size) this._status(size.message);
    else if (previous > 0) this._status(`Back within the dense limit of ${MAX_DENSE_QUBITS} qubits.`);
  },
  // Created once; later circuit changes resize them (views keep their references).
  _ensureAuxFeatures(numQubits) {
    if (this._AIBuilderUI && !this._aiBuilder) this._aiBuilder = new this._AIBuilderUI({ numQubits, cache: this._cache });
    if (this._IOAnalyzerUI && !this._ioAnalyzer) this._ioAnalyzer = new this._IOAnalyzerUI({ numQubits, cache: this._cache });
    this._syncAuxQubitCounts(this._currentCircuit);
  },
  _setCircuit(circuit, { record = true } = {}) {
    if (!(circuit instanceof Circuit)) {
      throw new TypeError('AppController expects a Circuit instance');
    }
    const previousBreakpoints = this.getBreakpoints();
    // A running playback belongs to the old circuit.
    if (this._playInterval) { clearInterval(this._playInterval); this._playInterval = null; }
    this._currentCircuit = circuit;
    this._pauseInfo = null;
    this._heavyReadouts = false;
    const instructions = flattenCircuit(circuit);
    const schedule = scheduleColumns(instructions);
    this._schedule = schedule;
    this._stepTrace = new StepTrace(schedule, circuit.numQubits);
    // Show the final state after every edit (up to 14 qubits); larger circuits wait for Simulate.
    if (circuit.numQubits <= 14) this._stepTrace.seek(this._stepTrace.scheduleLength);
    this._columnOfStep = schedule.map((exec) => exec.instructions[0].column);
    // Expanded boxes may run past the last stored column: the grid (and the step map) extends to cover them.
    this._stepMap = makeStepColumnMap(this._columnOfStep, gridExtent(circuit.columns, widthTable(circuit.subcircuits)));
    if (this._Inspector) {
      this._inspector = new this._Inspector(this._stepTrace);
    }
    if (this._Debugger) {
      this._debugger = new this._Debugger(this._stepTrace);
      this._debuggerUI = new this._DebuggerUI(this._debugger);
      this._debuggerUI.onStepChange(() => this.notify());
      this._lastHit = null;
      if (typeof this._debugger.onBreakpointHit === 'function') this._debugger.onBreakpointHit((hit, step) => { this._lastHit = { hit, step }; });
      this._carryBreakpoints(previousBreakpoints);
      this._restoreConditionalBreakpoints();
    }
    this._syncAuxQubitCounts(circuit);
    this._noteSize(circuit.numQubits);
    this._validateSelection();
    if (record && !this._gesture) this._history.push(circuit);
    this.refreshDebuggerTimeline();
  },

  // ------------------------------------------------------------------
  // Structure: rows, columns, reset/new-circuit
  // ------------------------------------------------------------------

  addQubitRow() {
    const circuit = this._currentCircuit;
    const n = circuit.numQubits;
    const limitStatus = this.getQubitLimitStatus(n + 1);
    if (!limitStatus.allowed) {
      this._status(`Qubit count ${n + 1} exceeds browser limit of ${limitStatus.maxQubits}. Row not added.`);
      return { conflict: true, reason: 'qubit limit exceeded' };
    }
    const nextCircuit = circuit.withRows(n + 1);
    this._setCircuit(nextCircuit);
    this._status(`Added qubit row ${n}.`)
    return { conflict: false };
  },

  removeQubitRow(row) {
    const circuit = this._currentCircuit;
    const n = circuit.numQubits;
    if (!Number.isInteger(row) || row < 0 || row >= n) {
      this._status(`Invalid row ${row}.`);
      return { conflict: true, reason: 'invalid-coordinate' };
    }
    for (let ci = 0; ci < circuit.columns.length; ci += 1) {
      for (const gate of circuit.columns[ci].gates) {
        if (gate.subcircuit !== undefined && gate.rows.includes(row)) {
          this._status(`Cannot remove row ${row}: subcircuit '${gate.subcircuit}' covers it at column ${ci}.`);
          return { conflict: true, reason: 'gate exists on row' };
        }
        if (gate.target === row) {
          this._status(`Cannot remove row ${row}: gate '${gate.name}' targets it at column ${ci}.`);
          return { conflict: true, reason: 'gate exists on row' };
        }
        if (gate.target2 !== undefined && gate.target2 === row) {
          this._status(`Cannot remove row ${row}: gate '${gate.name}' uses it as target2 at column ${ci}.`);
          return { conflict: true, reason: 'gate exists on row' };
        }
        for (const c of gate.controls) {
          if (c.row === row) {
            this._status(`Cannot remove row ${row}: gate '${gate.name}' controls it at column ${ci}.`);
            return { conflict: true, reason: 'gate exists on row' };
          }
        }
      }
    }
    const remap = (r) => (r > row ? r - 1 : r);
    const nextColumns = circuit.columns.map((column) => {
      const nextGates = column.gates.map((gate) => {
        if (gate.subcircuit !== undefined) {
          return new Gate({ subcircuit: gate.subcircuit, target: remap(gate.target), rowSpan: gate.rowSpan, expanded: gate.expanded });
        }
        const nextTarget = remap(gate.target);
        const nextTarget2 = gate.target2 !== undefined ? remap(gate.target2) : undefined;
        const nextControls = gate.controls.map((c) => ({ row: remap(c.row), on: c.on }));
        return new Gate({ name: gate.name, target: nextTarget, target2: nextTarget2, thetaRad: gate.thetaRad, controls: nextControls });
      });
      return new GateColumn({ gates: nextGates });
    });
    const nextCircuit = circuit.withRows(n - 1, nextColumns);
    this._setCircuit(nextCircuit);
    this._status(`Removed qubit row ${row}.`);
    return { conflict: false };
  },

  addColumn() {
    const circuit = this._currentCircuit;
    const nextColumn = new GateColumn({ gates: [] });
    const nextCircuit = circuit.withColumnAt(circuit.columns.length, nextColumn);
    this._setCircuit(nextCircuit);
    this._status(`Added column ${circuit.columns.length}.`);
    return { conflict: false };
  },

  // Kept for callers of the old API: deleting goes through the conflict-aware planner.
  removeColumn(column) {
    const extent = gridExtent(this._currentCircuit.columns, widthTable(this._currentCircuit.subcircuits));
    if (!Number.isInteger(column) || column < 0 || column >= extent) {
      this._status(`Invalid column ${column}.`);
      return { conflict: true, reason: 'invalid-coordinate' };
    }
    return this.deleteColumns(column, column);
  },

  clearCircuit() {
    const circuit = this._currentCircuit;
    const nextCircuit = new Circuit({ numQubits: circuit.numQubits, columns: [] });
    this._setCircuit(nextCircuit);
    this._status('Circuit cleared.');
    return { conflict: false };
  },

  placeSubcircuitCircuit(nextCircuit) {
    if (!(nextCircuit instanceof Circuit)) {
      throw new TypeError('placeSubcircuitCircuit expects a Circuit instance');
    }
    this._setCircuit(nextCircuit);
    this._status('Subcircuit placed.');
    return { conflict: false };
  },

  newCircuit(numQubits) {
    const limitStatus = this.getQubitLimitStatus(numQubits);
    if (!limitStatus.allowed) {
      this._status(`Qubit count ${numQubits} exceeds browser limit of ${limitStatus.maxQubits}. Circuit not created.`);
      return { conflict: true, reason: 'qubit limit exceeded' };
    }
    const circuit = new Circuit({ numQubits, columns: [] });
    this._setCircuit(circuit);
    this._bumpDocumentEpoch();
    this._ensureAuxFeatures(numQubits);
    this._status('')
    return { conflict: false };
  },
};
