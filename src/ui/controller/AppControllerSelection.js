// =============================================================================
// src/ui/controller/AppControllerSelection.js
// -----------------------------------------------------------------------------
// Selection, clipboard and positional row/column edits mixed into AppController.
// The single selected gate cell (`getSelectedCell`) is a one-cell Selection;
// richer selections (rectangles, rows, column ranges) live in `_multi`.
// The clipboard is in-app state (`_clipboard`); the command layer mirrors it to the
// system clipboard as canonical JSON (clipboardJson / setClipboardFromJson).
// =============================================================================

import { Selection } from '../../editor/Selection.js';
import { copySelection, deleteSelection, gatesInSelection, pasteClip } from '../../editor/_clipboard.js';
import { insertRowAt, removeRowAt, insertColumnAt, trimEmptiedTail } from '../../circuit/_circuitEdits.js';
import { groupIntoSubcircuit } from '../../circuit/_circuitGroup.js';
import { normalizeName } from '../../editor/subcircuitLibrary.js';
import { Circuit } from '../../circuit/Circuit.js';
import { GateColumn } from '../../circuit/GateColumn.js';
import { Serializer } from '../../circuit/Serializer.js';

const conflict = (reason) => ({ conflict: true, reason });

export const AppControllerSelection = {
  clearSelection() {
    this._selectedEntry = null; this._selectedColumn = null; this._selectedRow = null; this._multi = null; this._cursor = null;
    this.draw(); this._emitChange();
  },
  // After the circuit changed (undo, redo, import, delete elsewhere): the gate selection, the
  // multi-selection, highlights, hover, anchor and cursor are clamped so none points at a
  // cell or row that no longer exists. Returns true when something was dropped or moved.
  _validateSelection() {
    const circuit = this._currentCircuit;
    const rows = circuit.numQubits;
    const cols = circuit.columns.length;
    let changed = false;
    if (this._selectedColumn !== null && this._selectedRow !== null) {
      const hit = this._interaction.getSelectedGate(circuit, this._selectedColumn, this._selectedRow);
      if (hit.conflict) { this._selectedColumn = null; this._selectedRow = null; changed = true; }
    }
    if (this._multi) {
      const m = this._multi;
      const cells = m.cells.filter((c) => c.column < cols && c.row < rows);
      const selRows = m.rows.filter((r) => r < rows);
      const selCols = m.columns.filter((c) => c < cols);
      if (cells.length !== m.cells.length || selRows.length !== m.rows.length || selCols.length !== m.columns.length) {
        const next = new Selection({ cells, rows: selRows, columns: selCols });
        this._multi = next.isEmpty() ? null : next;
        changed = true;
      }
    }
    if (this._highlights) {
      const h = { rows: this._highlights.rows.filter((r) => r < rows), columns: this._highlights.columns.filter((c) => c < cols) };
      if (h.rows.length !== this._highlights.rows.length || h.columns.length !== this._highlights.columns.length) {
        this._highlights = h.rows.length || h.columns.length ? h : null;
        changed = true;
      }
    }
    const outside = (cell) => cell && (cell.column >= cols || cell.row >= rows);
    if (outside(this._hoverCell)) { this._hoverCell = null; changed = true; }
    if (outside(this._anchor)) { this._anchor = null; changed = true; }
    if (this._cursor && (this._cursor.column > cols || this._cursor.row >= rows)) {
      this._cursor = { column: Math.min(this._cursor.column, cols), row: Math.min(this._cursor.row, rows - 1) };
      changed = true;
    }
    if (this._conflictCells?.some(outside)) { this._conflictCells = this._conflictCells.filter((c) => !outside(c)); changed = true; }
    return changed;
  },
  getCursor() { return this._cursor ? { ...this._cursor } : null; },
  // Keyboard cursor: any cell, plus one column past the last (placing there appends a column).
  // It selects the gate under it, if any; the armed palette entry is left alone.
  setCursor(cell) {
    const circuit = this._currentCircuit;
    const column = Math.max(0, Math.min(circuit.columns.length, cell.column));
    const row = Math.max(0, Math.min(circuit.numQubits - 1, cell.row));
    this._cursor = { column, row };
    this._multi = null;
    const hit = this._interaction.getSelectedGate(circuit, column, row);
    this._selectedColumn = hit.conflict ? null : column;
    this._selectedRow = hit.conflict ? null : row;
    this.notify();
  },
  getSelectedCell() { return this._selectedColumn === null || this._selectedRow === null ? null : { column: this._selectedColumn, row: this._selectedRow }; },
  getSelection() {
    if (this._multi) return this._multi;
    const cell = this.getSelectedCell();
    return cell ? Selection.ofCell(cell.column, cell.row) : Selection.empty();
  },
  selectionDims() { return { numQubits: this._currentCircuit.numQubits, numColumns: this._currentCircuit.columns.length }; },
  selectionBounds() { return this.getSelection().bounds(this.selectionDims()); },
  hasGateAt(column, row) { return !this._interaction.getSelectedGate(this._currentCircuit, column, row).conflict; },
  selectionRowSpan() { return this.getSelection().rowSpan(); },
  selectionColumnSpan() { return this.getSelection().columnSpan(); },
  selectionHasGates() { return gatesInSelection(this._currentCircuit, this.getSelection()).length > 0; },
  selectionPayload() {
    return {
      selection: this.getSelection().toView(), rubberBand: this._rubberBand ?? null, highlights: this._highlights ?? null,
      cursor: this._cursor ?? null, cursorGhost: this._selectedEntry ? (this._selectedEntry.label ?? this._selectedEntry.name) : null,
      pastePreview: this.pastePreview(),
    };
  },
  // Rows/columns an analysis result talks about (soft overlay); null clears.
  setHighlights(highlights) {
    const has = highlights && (highlights.rows?.length || highlights.columns?.length);
    this._highlights = has ? { rows: [...(highlights.rows ?? [])], columns: [...(highlights.columns ?? [])] } : null;
    this.draw();
  },
  setRubberBand(rect) { this._rubberBand = rect; this.draw(); },

  // A selection holding exactly one gate cell becomes the classic single-cell selection.
  setSelection(selection, { anchor } = {}) {
    const circuit = this._currentCircuit;
    this._selectedColumn = null;
    this._selectedRow = null;
    const cell = selection.isSingleCell() ? selection.cells[0] : null;
    const hit = cell ? this._interaction.getSelectedGate(circuit, cell.column, cell.row) : { conflict: true };
    if (cell && !hit.conflict) {
      this._multi = null;
      this._selectedColumn = cell.column;
      this._selectedRow = cell.row;
      this._cursor = { column: cell.column, row: cell.row };
    } else {
      this._multi = selection.isEmpty() ? null : selection;
    }
    if (anchor !== undefined) this._anchor = anchor;
    this.draw();
    this._emitChange();
  },
  selectCellAt(column, row) { this.setSelection(Selection.ofCell(column, row), { anchor: { column, row } }); },
  extendSelectionTo(column, row) {
    const from = this.getSelectedCell() ?? this._anchor ?? { column, row };
    this.setSelection(Selection.ofRect(from.column, from.row, column, row), { anchor: from });
  },
  selectRow(row, { extend = false } = {}) {
    const from = extend && Number.isInteger(this._rowAnchor) ? this._rowAnchor : row;
    this._rowAnchor = from;
    this.setSelection(Selection.ofRows(from, row));
  },
  selectColumn(column, { extend = false } = {}) {
    const from = extend && Number.isInteger(this._columnAnchor) ? this._columnAnchor : column;
    this._columnAnchor = from;
    this.setSelection(Selection.ofColumns(from, column));
  },
  selectAll() { this.setSelection(Selection.ofRows(0, this._currentCircuit.numQubits - 1)); },

  // ------------------------------------------------------------------
  // Clipboard
  // ------------------------------------------------------------------

  hasClipboard() { return Boolean(this._clipboard); },
  // Canonical JSON of the copied fragment (a circuit whose rows are the fragment's rows), or null.
  clipboardJson() {
    const clip = this._clipboard;
    if (!clip) return null;
    return Serializer.toJson(new Circuit({ numQubits: clip.rowCount, columns: clip.columns.map((gates) => new GateColumn({ gates })), subcircuits: clip.subcircuits }));
  },
  // Adopts a canonical JSON circuit/fragment (e.g. from the system clipboard) as the clipboard.
  setClipboardFromJson(text) {
    let circuit;
    try { circuit = Serializer.fromJson(text); } catch { return conflict('not a circuit'); }
    if (circuit.columns.length === 0 || !circuit.columns.some((c) => c.gates.length > 0)) return conflict('no gates');
    this._clipboard = Object.freeze({
      columnCount: circuit.columns.length, rowCount: circuit.numQubits, origin: Object.freeze({ column: 0, row: 0 }),
      columns: circuit.columns.map((c) => [...c.gates]), subcircuits: circuit.subcircuits,
    });
    this._pastePreview = true;
    return { conflict: false };
  },
  // Where Paste lands: the selection's top-left, else the keyboard cursor, else the last clicked cell.
  _pasteTarget() {
    const bounds = this.selectionBounds();
    const at = bounds ? { column: bounds.column0, row: bounds.row0 } : (this._cursor ?? this._anchor ?? { column: 0, row: 0 });
    const clip = this._clipboard;
    return { column: at.column, row: Math.max(0, Math.min(at.row, this._currentCircuit.numQubits - (clip ? clip.rowCount : 1))) };
  },
  // The clip's footprint at the paste position while a copy is waiting to be pasted, else null.
  pastePreview() {
    if (!this._clipboard || !this._pastePreview) return null;
    return { ...this._pasteTarget(), columns: this._clipboard.columnCount, rows: this._clipboard.rowCount };
  },
  dismissPastePreview() { if (this._pastePreview) { this._pastePreview = false; this.draw(); } },
  copySelection() {
    const clip = copySelection(this._currentCircuit, this.getSelection());
    if (!clip) { this._status('Nothing selected to copy.'); return conflict('empty selection'); }
    this._clipboard = clip;
    this._pastePreview = true;
    const n = clip.columns.reduce((sum, gates) => sum + gates.length, 0);
    this._status(`Copied ${n} gate${n === 1 ? '' : 's'}.`);
    return { conflict: false };
  },
  cutSelection() {
    const copied = this.copySelection();
    if (copied.conflict) return copied;
    return this.deleteSelection();
  },
  deleteSelection() {
    const circuit = this._currentCircuit;
    const next = deleteSelection(circuit, this.getSelection());
    if (next === circuit) { this._status('Nothing selected to delete.'); return conflict('empty selection'); }
    this._setCircuit(trimEmptiedTail(circuit, next));
    this.clearSelection();
    this._status('Deleted selection.');
    return { conflict: false };
  },
  _pasteInto(column, row, options, clip = this._clipboard) {
    let next;
    try { next = pasteClip(this._currentCircuit, clip, column, row, options); } catch (err) { this._status(err.message); return conflict(err.message); }
    this._setCircuit(next);
    this.setSelection(Selection.ofRect(column, row, column + clip.columnCount - 1, row + clip.rowCount - 1), { anchor: { column, row } });
    return { conflict: false };
  },
  // Pastes at the selection's top-left (or the last clicked cell), pulling the clip up if it would overflow.
  pasteClipboard() {
    const clip = this._clipboard;
    if (!clip) { this._status('Clipboard is empty.'); return conflict('empty clipboard'); }
    const at = this._pasteTarget();
    const row = Math.min(at.row, this._currentCircuit.numQubits - clip.rowCount);
    if (this._currentCircuit.numQubits < clip.rowCount) { this._status(`Clipboard needs ${clip.rowCount} rows.`); return conflict('too few rows'); }
    const result = this._pasteInto(at.column, row, {});
    if (!result.conflict) { this._pastePreview = false; this._status('Pasted.'); }
    return result;
  },
  // Copies the selection and inserts it as new columns right after itself.
  duplicateSelection() {
    const clip = copySelection(this._currentCircuit, this.getSelection());
    if (!clip) { this._status('Nothing selected to duplicate.'); return conflict('empty selection'); }
    const result = this._pasteInto(clip.origin.column + clip.columnCount, clip.origin.row, { insert: true }, clip);
    if (!result.conflict) this._status('Duplicated selection.');
    return result;
  },

  // ------------------------------------------------------------------
  // Grouping, positional structure edits, gate replacement
  // ------------------------------------------------------------------

  groupSelection(rawName) {
    const bounds = this.selectionBounds();
    if (!bounds) { this._status('Select the gates to group first.'); return conflict('empty selection'); }
    const name = normalizeName(rawName);
    let result;
    try { result = groupIntoSubcircuit(this._currentCircuit, bounds, name); } catch (err) { this._status(`Cannot group: ${err.message}`); return conflict(err.message); }
    this._setCircuit(trimEmptiedTail(this._currentCircuit, result.circuit));
    this.setSelection(Selection.ofCell(result.box.column, result.box.row));
    this._status(`Grouped selection into subcircuit '${name}'.`);
    return { conflict: false };
  },
  insertQubitRowAt(row) {
    const limit = this.getQubitLimitStatus(this.numQubits + 1);
    if (!limit.allowed) { this._status(`Qubit count ${this.numQubits + 1} exceeds browser limit of ${limit.maxQubits}.`); return conflict('qubit limit exceeded'); }
    let next;
    try { next = insertRowAt(this._currentCircuit, row); } catch (err) { this._status(err.message); return conflict(err.message); }
    this._setCircuit(next);
    this.setSelection(Selection.ofRows(row));
    this._status(`Inserted qubit row ${row}.`);
    return { conflict: false };
  },
  removeQubitRowAt(row) {
    let next;
    try { next = removeRowAt(this._currentCircuit, row); } catch (err) { this._status(err.message); return conflict(err.message); }
    this._setCircuit(next);
    this.clearSelection();
    this._status(`Removed qubit row ${row}.`);
    return { conflict: false };
  },
  insertColumnAtIndex(column) {
    let next;
    try { next = insertColumnAt(this._currentCircuit, column); } catch (err) { this._status(err.message); return conflict(err.message); }
    this._setCircuit(next);
    this.setSelection(Selection.ofColumns(column));
    this._status(`Inserted column ${column}.`);
    return { conflict: false };
  },
  // Same-arity catalog gates the selected gate can be swapped for.
  replacementCandidates(column, row) {
    const hit = this._interaction.getSelectedGate(this._currentCircuit, column, row);
    if (hit.conflict || hit.gate.subcircuit !== undefined) return [];
    return this._catalog.filter((e) => !e.subcircuit && e.name !== hit.gate.name && e.arity === hit.gate.rows.length);
  },
  replaceGateWith(column, row, name) {
    const entry = this.findEntry(name);
    if (!entry) return conflict('unknown gate');
    const result = this._interaction.replaceGate(this._currentCircuit, column, row, entry);
    if (result.conflict) { this._status(result.reason); return conflict(result.reason); }
    this._setCircuit(result.circuit);
    this.selectGate(column, row);
    this._status(`Replaced gate with ${entry.label ?? entry.name}.`);
    return { conflict: false };
  },
};
