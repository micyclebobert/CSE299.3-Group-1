// =============================================================================
// src/ui/controller/AppControllerPlacement.js
// -----------------------------------------------------------------------------
// Gate placement methods mixed into AppController.
// =============================================================================

import { trimEmptiedTail } from '../../circuit/_circuitEdits.js';
import { Gate, GateColumn } from '../../circuit/GateColumn.js';
import { gridGeometry } from '../../editor/gridGeometry.js';
import { nearestFreeRows } from '../../editor/_freeRows.js';
import { gridExtent, widthTable } from '../../circuit/_boxLayout.js';
import { blockedAt, blockReason } from '../../editor/_placement.js';
import { cycleControlList, moveControlList } from '../../editor/_controlEdit.js';
import { gateControlCount, gateNeedsTarget2, isSubcircuit, hasFixedControlCount } from '../../editor/gateCatalog.js';

export const AppControllerPlacement = {
  placeGateAt(column, row, gateName) {
    const limitStatus = this.getQubitLimitStatus(this.numQubits);
    if (!limitStatus.allowed) {
      this._status(`Qubit count ${this.numQubits} exceeds browser limit of ${limitStatus.maxQubits}.`);
      return { conflict: true, reason: 'qubit limit exceeded' };
    }
    const entry = this.findEntry(gateName);
    if (!entry) return { conflict: true, reason: 'unknown gate' };
    const circuit = this._currentCircuit;
    const n = circuit.numQubits;
    if (!Number.isFinite(column) || !Number.isInteger(column) || !Number.isFinite(row) || !Number.isInteger(row) || column < 0 || row < 0 || row >= n) {
      this._status(`Invalid placement coordinates column=${column} row=${row}.`);
      return { conflict: true, reason: 'coordinate out of range' };
    }
    if (entry.subcircuit === true) return this.placeSubcircuitAt(column, row, entry);
    const result = this._tryPlace(entry, column, row);
    if (result.conflict) return { conflict: true, reason: result.reason };
    return { conflict: false };
  },
  placeGateFromCell(cell, entry, { onPlace = () => {} } = {}) {
    const circuit = this._currentCircuit;
    const n = circuit.numQubits;
    const { column, row } = cell;
    if (!Number.isInteger(column) || column < 0 || !Number.isInteger(row) || row < 0 || row >= n) {
      this._status(`Invalid placement coordinates column=${column} row=${row}.`);
      return { conflict: true, reason: 'coordinate out of range' };
    }
    if (entry.subcircuit === true || isSubcircuit(entry.name)) {
      return this.placeSubcircuitAt(column, row, entry);
    }
    // Keyboard placement has no preceding pointer pick, so pick here (snap/drop need one).
    if (this._interaction.phase === 'idle') this._interaction.pick(entry, cell.x ?? 0, cell.y ?? 0);
    this._interaction.snap(cell.x ?? 0, cell.y ?? 0, gridGeometry.snap);
    const result = this._interaction.drop(circuit, { ...gridGeometry.snap, column, row });
    if (result.conflict) {
      this._status(result.reason);
      return { conflict: true, reason: result.reason };
    }
    this._setCircuit(result.circuit);
    this._status(`Placed ${entry.label ?? entry.name} at column ${column + 1}, q${row}.`);
    this.draw();
    onPlace();
    return { conflict: false };
  },

  // Drops one box whose top row is `row`. Reports a conflict instead of throwing.
  placeSubcircuitAt(column, row, entry) {
    const circuit = this._currentCircuit;
    if (!circuit) return { conflict: true, reason: 'no-circuit' };
    if (!entry || !entry.circuit) {
      this._status(`Subcircuit '${entry ? entry.name : ''}' has no definition.`);
      return { conflict: true, reason: 'empty-definition' };
    }
    if (!Number.isInteger(column) || column < 0 || !Number.isInteger(row) || row < 0 || row >= circuit.numQubits) {
      this._status(`Invalid placement coordinates column=${column} row=${row}.`);
      return { conflict: true, reason: 'coordinate out of range' };
    }
    const result = this._interaction.placeBox(circuit, entry, column, row);
    if (result.conflict) {
      this._status(`Cannot place '${entry.label ?? entry.name}': ${result.reason}.`);
      return { conflict: true, reason: result.reason };
    }
    this._setCircuit(result.circuit);
    this.draw();
    this._status(`Subcircuit '${entry.label ?? entry.name}' placed at column ${column} row ${row}.`);
    return { conflict: false };
  },
  _tryPlace(entry, column, row) {
    const circuit = this._currentCircuit;
    const n = circuit.numQubits;
    const existing = circuit.columns[column] ?? null;
    const usedRows = blockedAt(circuit, column);
    if (usedRows.has(row)) return { circuit: null, conflict: true, reason: blockReason(circuit, column, row) };
    usedRows.add(row);
    const controlsNeeded = gateControlCount(entry.name);
    const needsTarget2 = gateNeedsTarget2(entry.name);
    const extraNeeded = controlsNeeded + (needsTarget2 ? 1 : 0);
    const extraRows = nearestFreeRows(n, usedRows, row, extraNeeded);
    if (extraRows.length < extraNeeded) return { circuit: null, conflict: true, reason: 'insufficient free rows for gate arity' };
    const controls = extraRows.slice(0, controlsNeeded).map((r) => ({ row: r, on: true }));
    const target2 = needsTarget2 ? extraRows[controlsNeeded] : undefined;
    let thetaRad = undefined;
    if (entry.parameterized && entry.defaultTheta !== undefined) thetaRad = entry.defaultTheta;
    const gate = new Gate({ name: entry.name, target: row, target2, thetaRad, controls });
    const nextColumns = [...circuit.columns];
    const nextColumn = existing
      ? new GateColumn({ gates: [...existing.gates, gate] })
      : new GateColumn({ gates: [gate] });
    while (nextColumns.length < column) nextColumns.push(new GateColumn({ gates: [] }));
    nextColumns[column] = nextColumn;
    let nextCircuit;
    try { nextCircuit = circuit.withColumns(nextColumns); } catch (err) { this._status(err.message); return { circuit: null, conflict: true, reason: err.message }; }
    this._setCircuit(nextCircuit);
    return { circuit: nextCircuit, conflict: false };
  },
  // Palette entry for a placed box, or a stand-in when its source is not in the library.
  _entryForBox(gate) {
    const found = this.allEntries().find((e) => e.subcircuit === true && e.subcircuitName === gate.subcircuit);
    if (found) return found;
    return { name: gate.name, label: gate.name, category: 'Subcircuits', parameterized: false, arity: gate.rowSpan, controls: 0, antiControls: 0, subcircuit: true, subcircuitName: gate.subcircuit, rowSpan: gate.rowSpan };
  },
  // Cells the canvas highlights as drop conflicts while a drag is in flight.
  setConflictCells(cells) {
    const next = Array.isArray(cells) ? cells : [];
    const prev = this._conflictCells ?? [];
    if (prev.length === next.length && prev.every((c, i) => c.column === next[i].column && c.row === next[i].row)) return;
    this._conflictCells = next;
    this.draw();
  },
  // Sticky arming (Shift+click on a palette gate) keeps the gate armed after each placement.
  setArmSticky(sticky) { this._armSticky = Boolean(sticky); },
  isArmSticky() { return this._armSticky === true; },

  // Replaces the controls of the gate whose target is `row` in `column` with `build(gate)`.
  _editControls(column, row, build, message) {
    // A span cell of an expanded box resolves to the box's anchor cell first.
    const hit = this._interaction.getSelectedGate(this._currentCircuit, column, row);
    const anchor = hit.conflict ? { column, row } : { column: hit.column, row: hit.gate.subcircuit !== undefined ? hit.gate.target : row };
    column = anchor.column;
    row = anchor.row;
    const check = this._gateCell(column, row);
    if (!check.ok) { this._status(check.message); return { conflict: true, reason: check.reason }; }
    const { gate } = check;
    if (gate.subcircuit !== undefined) {
      this._status('Subcircuit boxes cannot have controls.');
      return { conflict: true, reason: 'subcircuit' };
    }
    const built = build(gate, blockedAt(this._currentCircuit, column));
    if (built.conflict) { this._status(built.reason); return built; }
    // CNOT / CZ / Toffoli / Cu1 / SWAP need an exact control count in the simulator: polarity and moves are fine, add / remove is not.
    const entry = this.findEntry(gate.name) ?? {};
    if (hasFixedControlCount(entry) && built.controls.length !== gate.controls.length) {
      this._status(`${gate.name} needs exactly ${gate.controls.length} control${gate.controls.length === 1 ? '' : 's'}; move one or flip it to an anti-control, but do not add or remove one.`);
      return { conflict: true, reason: 'fixed-control-count' };
    }
    const next = new Gate({ name: gate.name, target: gate.target, target2: gate.target2, thetaRad: gate.thetaRad, controls: built.controls });
    let nextCircuit;
    try { nextCircuit = this._withColumnReplaced(column, this._rebuildColumn(check.columnObj, gate, next)); } catch (err) { this._status(err.message); return { conflict: true, reason: err.message }; }
    this._setCircuit(nextCircuit);
    this._status(message);
    this.draw();
    this.notify();
    return { conflict: false };
  },
  // Alt+click: empty row -> control, control -> anti-control, anti-control -> removed.
  cycleControl(column, row, controlRow) {
    return this._editControls(column, row, (gate, used) => {
      const present = gate.controls.some((c) => c.row === controlRow);
      if (!present && (used.has(controlRow) || controlRow < 0 || controlRow >= this.numQubits)) {
        return { conflict: true, reason: `q${controlRow} is not free in column ${column + 1}.` };
      }
      return { controls: cycleControlList(gate.controls, controlRow) };
    }, `Updated control on row ${controlRow} at column=${column}.`);
  },
  // Dragging a control dot: moves it to another free row of the same column.
  moveControl(column, row, fromRow, toRow) {
    if (fromRow === toRow) return { conflict: false, noop: true };
    return this._editControls(column, row, (gate, used) => {
      if (!gate.controls.some((c) => c.row === fromRow)) return { conflict: true, reason: `No control on row ${fromRow}.` };
      if (toRow < 0 || toRow >= this.numQubits || used.has(toRow)) return { conflict: true, reason: `q${toRow} is not free in column ${column + 1}.` };
      return { controls: moveControlList(gate.controls, fromRow, toRow) };
    }, `Moved control from row ${fromRow} to row ${toRow} at column=${column}.`);
  },
  previewPlacementConflict(entry, column, row) {
    return this._interaction.previewConflict(this._currentCircuit, entry, column, row);
  },
  // Palette entry describing the gate under the selected cell (independent of the armed palette entry).
  getSelectedGateEntry() {
    const cell = this.getSelectedCell();
    if (!cell) return null;
    const hit = this._interaction.getSelectedGate(this._currentCircuit, cell.column, cell.row);
    if (hit.conflict) return null;
    const gate = hit.gate;
    if (gate.subcircuit !== undefined) return this._entryForBox(gate);
    return this._catalog.find((e) => e.name === gate.name) ?? null;
  },
  selectGate(column, row) {
    this._multi = null;
    if (Number.isInteger(column) && Number.isInteger(row)) this._cursor = { column, row };
    const circuit = this._currentCircuit;
    const n = circuit.numQubits;
    if (!Number.isInteger(column) || column < 0 || column >= gridExtent(circuit.columns, widthTable(circuit.subcircuits))) {
      this._status(`Invalid selection coordinates column=${column} row=${row}.`);
      this._selectedColumn = null;
      this._selectedRow = null;
      this.draw();
      this._emitChange();
      return { conflict: true, reason: 'coordinate out of range' };
    }
    if (!Number.isInteger(row) || row < 0 || row >= n) {
      this._status(`Invalid selection coordinates column=${column} row=${row}.`);
      this._selectedColumn = null;
      this._selectedRow = null;
      this.draw();
      this._emitChange();
      return { conflict: true, reason: 'coordinate out of range' };
    }
    const result = this._interaction.getSelectedGate(circuit, column, row);
    if (result.conflict) {
      this._status(result.reason);
      this._selectedColumn = null;
      this._selectedRow = null;
      this.draw();
      this._emitChange();
      return { conflict: true, reason: result.reason };
    }
    this._selectedColumn = result.column;
    this._selectedRow = row;
    this.notify();
    return { conflict: false, gate: result.gate, column: result.column, row };
  },
  moveGate(column, row, newColumn, newRow) {
    const circuit = this._currentCircuit;
    const n = circuit.numQubits;
    // The source must exist; the destination may be an empty column past the end (the canvas shows spare columns).
    for (const [c, r, isSource] of [[column, row, true], [newColumn, newRow, false]]) {
      if (!Number.isInteger(c) || c < 0 || (isSource && c >= gridExtent(circuit.columns, widthTable(circuit.subcircuits))) || !Number.isInteger(r) || r < 0 || r >= n) {
        this._status(`Invalid move coordinates column=${c} row=${r}.`);
        return { conflict: true, reason: 'coordinate out of range' };
      }
    }
    const result = this._interaction.moveGate(circuit, column, row, newColumn, newRow);
    if (result.conflict) {
      this._status(result.reason);
      return { conflict: true, reason: result.reason };
    }
    if (!result.noop) {
      this._setCircuit(trimEmptiedTail(circuit, result.circuit));
      this.draw();
      this.notify();
    }
    this._multi = null;
    this._selectedColumn = result.newAnchor ?? newColumn;
    this._selectedRow = newRow;
    this.draw();
    this._emitChange();
    return { conflict: false, noop: Boolean(result.noop) };
  },
  deleteGate(column, row) {
    const circuit = this._currentCircuit;
    const n = circuit.numQubits;
    if (!Number.isInteger(column) || column < 0 || column >= gridExtent(circuit.columns, widthTable(circuit.subcircuits)) || !Number.isInteger(row) || row < 0 || row >= n) {
      this._status(`Invalid delete coordinates column=${column} row=${row}.`);
      return { conflict: true, reason: 'coordinate out of range' };
    }
    const result = this._interaction.deleteGate(circuit, column, row);
    if (result.conflict) {
      this._status(result.reason);
      return { conflict: true, reason: result.reason };
    }
    this._setCircuit(trimEmptiedTail(circuit, result.circuit));
    this.clearSelection();
    this.draw();
    this.notify();
    return { conflict: false };
  },
};
