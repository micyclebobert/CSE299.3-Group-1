// =============================================================================
// src/ui/controller/AppControllerSelection.js
// -----------------------------------------------------------------------------
// Selection, clipboard and positional row/column edits mixed into AppController.
// The single selected gate cell (`getSelectedCell`) is a one-cell Selection;
// richer selections (rectangles, rows, column ranges) live in `_multi`.
// The clipboard is in-app state (`_clipboard`), never the system clipboard.
// =============================================================================

import { Selection } from '../../editor/Selection.js';
import { copySelection, deleteSelection, gatesInSelection, pasteClip } from '../../editor/clipboard.js';
import { insertRowAt, removeRowAt, insertColumnAt } from '../../circuit/circuitEdits.js';
import { groupIntoSubcircuit } from '../../circuit/circuitGroup.js';
import { normalizeName } from '../../editor/subcircuitLibrary.js';

const conflict = (reason) => ({ conflict: true, reason });

export const AppControllerSelection = {
  clearSelection() {
    this._selectedEntry = null; this._selectedColumn = null; this._selectedRow = null; this._multi = null;
    this.draw(); this._emitChange();
  },
  // Drops the cell selection when its gate no longer exists (undo, import, delete elsewhere).
  _validateSelection() {
    if (this._selectedColumn === null || this._selectedRow === null) return;
    const hit = this._interaction.getSelectedGate(this._currentCircuit, this._selectedColumn, this._selectedRow);
    if (hit.conflict) { this._selectedColumn = null; this._selectedRow = null; }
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
  selectionPayload() { return { selection: this.getSelection().toView(), rubberBand: this._rubberBand ?? null, highlights: this._highlights ?? null }; },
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
  copySelection() {
    const clip = copySelection(this._currentCircuit, this.getSelection());
    if (!clip) { this._status('Nothing selected to copy.'); return conflict('empty selection'); }
    this._clipboard = clip;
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
    this._setCircuit(next);
    this.clearSelection();
    this._status('Deleted selection.');
    return { conflict: false };
  },
  _pasteInto(column, row, options) {
    const clip = this._clipboard;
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
    const bounds = this.selectionBounds();
    const at = bounds ? { column: bounds.column0, row: bounds.row0 } : (this._anchor ?? { column: 0, row: 0 });
    const row = Math.min(at.row, this._currentCircuit.numQubits - clip.rowCount);
    if (row < 0) { this._status(`Clipboard needs ${clip.rowCount} rows.`); return conflict('too few rows'); }
    const result = this._pasteInto(at.column, row, {});
    if (!result.conflict) this._status('Pasted.');
    return result;
  },
  // Copies the selection and inserts it as new columns right after itself.
  duplicateSelection() {
    const clip = copySelection(this._currentCircuit, this.getSelection());
    if (!clip) { this._status('Nothing selected to duplicate.'); return conflict('empty selection'); }
    this._clipboard = clip;
    const result = this._pasteInto(clip.origin.column + clip.columnCount, clip.origin.row, { insert: true });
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
    this._setCircuit(result.circuit);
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
