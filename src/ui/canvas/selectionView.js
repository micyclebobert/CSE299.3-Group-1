// =============================================================================
// src/ui/canvas/selectionView.js
// -----------------------------------------------------------------------------
// Pointer side of the selection model, driven by placementView's single pointer
// state machine: header clicks (row label, ruler with Shift), Shift+click to
// extend, the rubber band over empty space, and right-click context menus.
// The menus themselves are built from commands elsewhere; this file only decides
// what the pointer is over, selects it, and asks `openMenu(kind, x, y)`.
// =============================================================================

import { hitTest, bandCells } from '../../editor/hitTest.js';
import { Selection } from '../../editor/Selection.js';
import { gridGeometry } from '../../editor/gridGeometry.js';
import { menuKindForSelection } from '../commands/contextMenuItems.js';

const DRAG_THRESHOLD = 4;
// Columns drawn past the circuit; keep equal to canvasRenderer's MIN_COLUMNS.
const VISIBLE_COLUMNS = 8;

export function initSelectionView(app, canvas, { toWorld, openMenu = () => {} }) {
  let band = null;
  const dims = () => {
    const circuit = app.currentCircuit;
    return { numQubits: circuit.numQubits, numColumns: Math.max(circuit.columns.length, VISIBLE_COLUMNS) };
  };
  const capture = (ev) => {
    try { if (ev.pointerId !== undefined) canvas.setPointerCapture(ev.pointerId); } catch { /* synthetic pointer */ }
  };

  // Shift+click on the ruler selects a column range; returns false for a plain click (breakpoint toggle).
  function ruler(ev, world) {
    if (!ev.shiftKey || !app.currentCircuit) return false;
    const hit = hitTest(world.x, world.y, dims());
    if (hit.region !== 'ruler') return false;
    app.selectColumn(hit.column, { extend: true });
    return true;
  }

  // Row label click selects the row (Shift extends); Shift+click on a cell extends the cell selection.
  function pointerDown(ev, world, { armed }) {
    if (!app.currentCircuit) return false;
    const hit = hitTest(world.x, world.y, dims());
    if (hit.region === 'rowLabel') { app.selectRow(hit.row, { extend: ev.shiftKey === true }); return true; }
    if (ev.shiftKey && !armed && hit.region === 'cell') { app.extendSelectionTo(hit.column, hit.row); return true; }
    return false;
  }

  // Empty-space press: becomes a rubber band once the pointer moves, else a plain cell click.
  function beginBand(ev, world) {
    capture(ev);
    band = { x0: world.x, y0: world.y, active: false, base: ev.shiftKey ? app.getSelection() : Selection.empty() };
  }

  function move(world) {
    if (!band) return;
    if (!band.active && Math.hypot(world.x - band.x0, world.y - band.y0) < DRAG_THRESHOLD) return;
    band.active = true;
    const rect = { x0: band.x0, y0: band.y0, x1: world.x, y1: world.y };
    const cells = bandCells(rect, dims());
    const picked = cells ? Selection.ofRect(cells.column0, cells.row0, cells.column1, cells.row1) : Selection.empty();
    app.setRubberBand(rect);
    app.setSelection(band.base.union(picked));
  }

  // True when the release belonged to a band / empty-space press.
  function up(world) {
    if (!band) return false;
    const finished = band;
    band = null;
    app.setRubberBand(null);
    if (!finished.active) {
      const hit = hitTest(world.x, world.y, dims());
      if (hit.region === 'cell' || (hit.region === 'empty' && hit.row >= 0 && hit.row < app.numQubits && hit.column >= 0)) app.selectCellAt(hit.column, hit.row);
      else app.clearSelection();
    }
    return true;
  }

  function cancel() {
    if (!band) return;
    band = null;
    app.setRubberBand(null);
  }

  // Right-click: select what is under the pointer (unless already inside the selection), then open its menu.
  function contextMenu(ev) {
    if (!app.currentCircuit) return;
    if (typeof ev.preventDefault === 'function') ev.preventDefault();
    const world = toWorld(ev.offsetX, ev.offsetY);
    const hit = hitTest(world.x, world.y, dims());
    let kind = 'canvas';
    if (hit.region === 'rowLabel') {
      if (!app.getSelection().rows.includes(hit.row)) app.selectRow(hit.row);
      kind = 'row';
    } else if (hit.region === 'ruler') {
      if (!app.getSelection().columns.includes(hit.column)) app.selectColumn(hit.column);
      kind = 'column';
    } else if (hit.region === 'cell') {
      const inSelection = app.getSelection().contains(hit.column, hit.row) && app.selectionHasGates();
      if (inSelection || app.hasGateAt(hit.column, hit.row)) {
        if (!inSelection) app.selectGate(hit.column, hit.row);
        kind = 'gate';
      } else {
        app.selectCellAt(hit.column, hit.row);
      }
    } else if (hit.region === 'empty' && hit.row >= 0 && hit.row < app.numQubits && hit.column >= 0) {
      app.selectCellAt(hit.column, hit.row);
    }
    openMenu(kind, ev.clientX, ev.clientY);
  }

  // Keyboard: menu for the current selection, anchored at its top-left cell.
  function openForSelection() {
    if (!app.currentCircuit) return;
    const selection = app.getSelection();
    const span = { row: selection.rowSpan()?.row0 ?? 0, column: selection.columnSpan()?.column0 ?? 0 };
    const centre = gridGeometry.cellCenter(span.column, span.row);
    const rect = canvas.getBoundingClientRect();
    const scale = app.viewScale ?? 1;
    openMenu(menuKindForSelection(selection, Boolean(app.getSelectedCell())), rect.left + centre.x * scale, rect.top + centre.y * scale);
  }

  canvas.addEventListener('contextmenu', contextMenu);
  return { ruler, pointerDown, beginBand, move, up, cancel, contextMenu, openForSelection };
}

export const selectionView = Object.freeze({
  initSelectionView,
});
