// =============================================================================
// src/editor/Interaction.js
// -----------------------------------------------------------------------------
// Pure drag-and-drop state machine for the qubit-row circuit editor.
// No DOM: all coordinates are plain numbers; snapping and placement are pure.
// Placement returns a new Circuit (immutable) and enforces intra-column row
// disjointness, mirroring GateColumn.
// =============================================================================

import { Circuit } from '../circuit/Circuit.js';
import { Gate, GateColumn } from '../circuit/GateColumn.js';
import { nearestFreeRows } from './_freeRows.js';
import { rewireGate } from './rewireGate.js';
import { gateAtCell, gridExtent, widthTable } from '../circuit/_boxLayout.js';
import { blockedAt, blockReason, insertGate, tryInsert } from './_placement.js';

export const PHASE_IDLE = 'idle';
export const PHASE_PICKED = 'picked';
export const PHASE_DRAGGING = 'dragging';

export function snapCell(x, y, { colPitch, rowPitch, colOffset = 0, rowOffset = 0 }) {
  if (!(colPitch > 0) || !(rowPitch > 0)) {
    throw new Error('snapCell requires positive colPitch and rowPitch');
  }
  const column = Math.round((x - colOffset) / colPitch);
  const row = Math.round((y - rowOffset) / rowPitch);
  return {
    column,
    row,
    x: colOffset + column * colPitch,
    y: rowOffset + row * rowPitch,
  };
}

export class Interaction {
  constructor() {
    this._phase = PHASE_IDLE;
    this._gateEntry = null;
    this._origin = { x: 0, y: 0 };
    this._pointer = { x: 0, y: 0 };
    this._cell = { column: 0, row: 0, x: 0, y: 0 };
    this._captured = false;
    this._ghostOffset = { x: 0, y: 0 };
    this._dropTarget = { column: 0, row: 0, conflict: false };
  }

  get phase() {
    return this._phase;
  }

  get gateEntry() {
    return this._gateEntry;
  }

  get pointer() {
    return { x: this._pointer.x, y: this._pointer.y };
  }

  get cell() {
    return { column: this._cell.column, row: this._cell.row, x: this._cell.x, y: this._cell.y };
  }

  get pointerCaptured() {
    return this._captured;
  }

  get ghostOffset() {
    return { x: this._ghostOffset.x, y: this._ghostOffset.y };
  }

  get dropTarget() {
    return { column: this._dropTarget.column, row: this._dropTarget.row, conflict: this._dropTarget.conflict };
  }

  capturePointer() {
    this._captured = true;
    return this;
  }

  releasePointerCapture() {
    this._captured = false;
    return this;
  }

  pick(gateEntry, x, y) {
    if (this._phase !== PHASE_IDLE) {
      throw new Error(`Interaction.pick: cannot pick while phase is ${this._phase}`);
    }
    this._phase = PHASE_PICKED;
    this._gateEntry = gateEntry;
    this._origin = { x, y };
    this._pointer = { x, y };
    this._cell = { column: 0, row: 0, x: 0, y: 0 };
    this._ghostOffset = { x: 0, y: 0 };
    this._dropTarget = { column: 0, row: 0, conflict: false };
    return this;
  }

  drag(x, y) {
    if (this._phase === PHASE_IDLE) {
      throw new Error('Interaction.drag: no gate picked');
    }
    this._phase = PHASE_DRAGGING;
    this._pointer = { x, y };
    return this;
  }

  snap(x, y, { colPitch, rowPitch, colOffset = 0, rowOffset = 0 } = {}) {
    if (this._phase === PHASE_IDLE) {
      throw new Error('Interaction.snap: no gate picked');
    }
    this._cell = snapCell(x, y, { colPitch, rowPitch, colOffset, rowOffset });
    this._ghostOffset = { x: this._pointer.x - this._cell.x, y: this._pointer.y - this._cell.y };
    this._dropTarget = { column: this._cell.column, row: this._cell.row, conflict: false };
    return { ...this._cell };
  }

  setDropTargetConflict(conflict) {
    this._dropTarget.conflict = Boolean(conflict);
    return this;
  }

  cancel() {
    this._phase = PHASE_IDLE;
    this._gateEntry = null;
    this._cell = { column: 0, row: 0, x: 0, y: 0 };
    this._ghostOffset = { x: 0, y: 0 };
    this._dropTarget = { column: 0, row: 0, conflict: false };
    return this;
  }

  drop(circuit, { colPitch, rowPitch, colOffset = 0, rowOffset = 0, column: overrideColumn, row: overrideRow } = {}) {
    const hadPicked = this._phase !== PHASE_IDLE;
    const gateEntry = this._gateEntry;
    const column = Number.isInteger(overrideColumn) ? overrideColumn : this._cell.column;
    const row = Number.isInteger(overrideRow) ? overrideRow : this._cell.row;

    this.cancel();

    if (!hadPicked || !gateEntry) {
      this._dropTarget = { column, row, conflict: true };
      return { circuit: null, column, row, gateEntry: null, conflict: true, reason: 'nothing picked' };
    }
    if (!(circuit instanceof Circuit)) {
      throw new TypeError('Interaction.drop expects a Circuit instance');
    }
    if (!Number.isInteger(column) || column < 0) {
      this._dropTarget = { column, row, conflict: true };
      return { circuit: null, column, row, gateEntry, conflict: true, reason: 'invalid column' };
    }
    if (!Number.isInteger(row) || row < 0 || row >= circuit.numQubits) {
      this._dropTarget = { column, row, conflict: true };
      return { circuit: null, column, row, gateEntry, conflict: true, reason: 'invalid row' };
    }

    const result = this._placeGate(circuit, gateEntry, column, row);
    this._dropTarget = { column, row, conflict: result.conflict };
    return result;
  }

  // Drop a subcircuit box whose top row snaps to `row`. Never throws on conflicts.
  placeBox(circuit, gateEntry, column, row) {
    const fail = (reason) => ({ circuit: null, column, row, gateEntry, conflict: true, reason });
    const name = gateEntry.subcircuitName;
    const definition = gateEntry.circuit ?? circuit.subcircuits[name];
    if (typeof name !== 'string' || !definition) return fail('unknown subcircuit');
    if (gateEntry.disabled) return fail('subcircuit would contain itself');
    const rowSpan = definition.numQubits;
    if (row + rowSpan > circuit.numQubits) {
      return fail(`'${name}' needs ${rowSpan} rows and would run past the last qubit row`);
    }
    const known = circuit.subcircuits[name];
    if (known && !known.isEqualTo(definition)) {
      return fail(`this circuit already contains a different '${name}'`);
    }
    const table = known ? circuit.subcircuits : { ...circuit.subcircuits, ...definition.subcircuits, [name]: definition };
    const expanded = gateEntry.expanded === true;
    const steps = widthTable(table)(name);
    const blocked = blockedAt(circuit, column, table);
    if (!expanded && steps > 1 && (circuit.columns[column]?.gates.length > 0 || blocked.size > 0)) {
      return fail(`'${name}' runs ${steps} steps; collapsed it needs an empty column (or expand it)`);
    }
    for (let r = row; r < row + rowSpan; r++) {
      if (blocked.has(r)) return fail(blockReason(circuit, column, r));
    }
    let next;
    try {
      next = insertGate(circuit, column, new Gate({ subcircuit: name, target: row, rowSpan, expanded }), table);
    } catch (err) {
      return fail(err.message);
    }
    return { circuit: next, column, row, gateEntry, conflict: false };
  }

  _placeGate(circuit, gateEntry, column, row) {
    if (gateEntry.subcircuit) return this.placeBox(circuit, gateEntry, column, row);
    const controlCount = Number.isInteger(gateEntry.controls) ? gateEntry.controls : 0;
    const needsTarget2 = gateEntry.target2 === true || Number.isInteger(gateEntry.target2);
    const parameterized = Boolean(gateEntry.parameterized);
    const defaultTheta = gateEntry.defaultTheta;

    const usedRows = blockedAt(circuit, column);
    if (usedRows.has(row)) {
      return { circuit: null, column, row, gateEntry, conflict: true, reason: blockReason(circuit, column, row) };
    }
    usedRows.add(row);

    const totalExtra = controlCount + (needsTarget2 ? 1 : 0);
    const extraRows = nearestFreeRows(circuit.numQubits, usedRows, row, totalExtra);
    if (extraRows.length < totalExtra) {
      return { circuit: null, column, row, gateEntry, conflict: true, reason: 'insufficient free rows' };
    }

    const controls = [];
    for (let i = 0; i < controlCount; i++) {
      controls.push({ row: extraRows[i], on: !(Array.isArray(gateEntry.controlOn) && gateEntry.controlOn[i] === false) });
    }
    const target2 = needsTarget2 ? extraRows[controlCount] : undefined;

    const gate = new Gate({
      name: gateEntry.name,
      target: row,
      controls,
      target2,
      ...(parameterized && defaultTheta !== undefined ? { thetaRad: defaultTheta } : {}),
    });

    const nextCircuit = tryInsert(circuit, column, gate, circuit.subcircuits);
    if (!nextCircuit) return { circuit: null, column, row, gateEntry, conflict: true, reason: 'placement would break the layout' };

    return { circuit: nextCircuit, column, row, gateEntry, conflict: false };
  }

  // Would dropping `gateEntry` at (column, row) conflict? Pure; never mutates or throws on conflicts.
  previewConflict(circuit, gateEntry, column, row) {
    if (!(circuit instanceof Circuit) || !gateEntry) return false;
    if (!Number.isInteger(column) || column < 0 || !Number.isInteger(row) || row < 0 || row >= circuit.numQubits) return true;
    return this._placeGate(circuit, gateEntry, column, row).conflict;
  }

  getSelectedGate(circuit, column, row) {
    if (!(circuit instanceof Circuit)) {
      throw new TypeError('Interaction.getSelectedGate expects a Circuit instance');
    }
    const widthOf = widthTable(circuit.subcircuits);
    if (!Number.isInteger(column) || column < 0 || column >= gridExtent(circuit.columns, widthOf)) {
      return { conflict: true, reason: 'invalid column' };
    }
    if (!Number.isInteger(row) || row < 0 || row >= circuit.numQubits) {
      return { conflict: true, reason: 'invalid row' };
    }
    const hit = gateAtCell(circuit.columns, widthOf, column, row);
    // `column` is the anchor column; `cellColumn` is the cell that was asked about (a span cell for expanded boxes).
    if (hit) return { gate: hit.gate, column: hit.column, cellColumn: column, row, conflict: false };
    return { conflict: true, reason: 'no gate at cell' };
  }

  selectCell(circuit, column, row) {
    return this.getSelectedGate(circuit, column, row);
  }

  deleteGate(circuit, column, row) {
    if (!(circuit instanceof Circuit)) {
      throw new TypeError('Interaction.deleteGate expects a Circuit instance');
    }
    const selected = this.getSelectedGate(circuit, column, row);
    if (selected.conflict) {
      return { circuit: null, column, row, gateEntry: null, conflict: true, reason: selected.reason };
    }

    const gate = selected.gate;
    const anchor = selected.column;
    const nextColumns = [...circuit.columns];
    nextColumns[anchor] = new GateColumn({ gates: circuit.columns[anchor].gates.filter((g) => g !== gate) });
    const nextCircuit = circuit.withColumns(nextColumns);

    return { circuit: nextCircuit, column: anchor, row, gateEntry: { name: gate.name }, conflict: false };
  }

  moveGate(circuit, column, row, newColumn, newRow) {
    if (!(circuit instanceof Circuit)) {
      throw new TypeError('Interaction.moveGate expects a Circuit instance');
    }
    const selected = this.getSelectedGate(circuit, column, row);
    if (selected.conflict) {
      return { circuit: null, column, row, newColumn, newRow, gateEntry: null, conflict: true, reason: selected.reason };
    }

    const badDest = (reason) => ({ circuit: null, column, row, newColumn, newRow, gateEntry: null, conflict: true, reason });
    if (!Number.isInteger(newColumn) || newColumn < 0) return badDest('invalid column');
    if (!Number.isInteger(newRow) || newRow < 0 || newRow >= circuit.numQubits) return badDest('invalid row');

    const gate = selected.gate;
    const anchor = selected.column;
    const isBox = gate.subcircuit !== undefined;
    // A box is grabbed by any covered cell; the drop cell positions the same grab point (row and span column).
    const grabOffset = isBox ? row - gate.target : 0;
    const newTarget = newRow - grabOffset;
    const newAnchor = newColumn - (column - anchor);
    if (newAnchor < 0) {
      return { circuit: null, column, row, newColumn, newRow, gateEntry: null, conflict: true, reason: 'box would start before the first column' };
    }
    if (newAnchor === anchor && newTarget === gate.target) {
      return { circuit, column, row, newColumn, newRow, gateEntry: { name: gate.name }, conflict: false, noop: true, newAnchor };
    }
    if (newTarget < 0) {
      return { circuit: null, column, row, newColumn, newRow, gateEntry: null, conflict: true, reason: 'box would start above the first qubit row' };
    }

    const afterDelete = this.deleteGate(circuit, column, row);
    if (afterDelete.conflict) {
      return afterDelete;
    }

    if (!isBox) {
      const moved = this._translateGate(afterDelete.circuit, gate, newAnchor, newTarget);
      if (moved) {
        return { circuit: moved, column, row, newColumn, newRow, newAnchor, gateEntry: { name: gate.name }, conflict: false };
      }
    }

    const gateEntry = isBox ? {
      name: gate.name,
      subcircuit: true,
      subcircuitName: gate.subcircuit,
      rowSpan: gate.rowSpan,
      expanded: gate.expanded,
    } : {
      name: gate.name,
      controls: gate.controls.length,
      controlOn: gate.controls.map((c) => c.on),
      target2: gate.target2,
      parameterized: gate.thetaRad !== undefined,
      defaultTheta: gate.thetaRad,
    };
    const result = this._placeGate(afterDelete.circuit, gateEntry, newAnchor, newTarget);
    if (result.conflict) {
      return { circuit: null, column, row, newColumn, newRow, gateEntry, conflict: true, reason: result.reason };
    }

    return { circuit: result.circuit, column, row, newColumn, newRow, newAnchor, gateEntry, conflict: false };
  }

  // Shift target, controls (keeping on/off) and target2 by the same row delta.
  // Returns null when any shifted row is off the grid or already used.
  _translateGate(circuit, gate, newColumn, newTarget) {
    const delta = newTarget - gate.target;
    const controls = gate.controls.map((c) => ({ row: c.row + delta, on: c.on }));
    const target2 = Number.isInteger(gate.target2) ? gate.target2 + delta : undefined;
    const rows = [newTarget, ...controls.map((c) => c.row), ...(target2 === undefined ? [] : [target2])];
    const used = blockedAt(circuit, newColumn);
    for (const r of rows) {
      if (r < 0 || r >= circuit.numQubits || used.has(r)) return null;
    }
    const moved = new Gate({ name: gate.name, target: newTarget, controls, target2, thetaRad: gate.thetaRad });
    return tryInsert(circuit, newColumn, moved, circuit.subcircuits);
  }

  replaceGate(circuit, column, row, gateEntry) {
    if (!(circuit instanceof Circuit)) {
      throw new TypeError('Interaction.replaceGate expects a Circuit instance');
    }
    const selected = this.getSelectedGate(circuit, column, row);
    if (selected.conflict) {
      return { circuit: null, column, row, gateEntry: null, conflict: true, reason: selected.reason };
    }

    const afterDelete = this.deleteGate(circuit, column, row);
    if (afterDelete.conflict) {
      return afterDelete;
    }

    const anchor = selected.column;
    const rewired = selected.gate.subcircuit === undefined && !gateEntry.subcircuit
      ? rewireGate(selected.gate, gateEntry, blockedAt(afterDelete.circuit, anchor))
      : null;
    const inserted = rewired ? tryInsert(afterDelete.circuit, anchor, rewired, afterDelete.circuit.subcircuits) : null;
    if (inserted) return { circuit: inserted, column: anchor, row, gateEntry, conflict: false };
    return this._placeGate(afterDelete.circuit, gateEntry, anchor, row);
  }
}
