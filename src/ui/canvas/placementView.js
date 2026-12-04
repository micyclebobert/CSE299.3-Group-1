// =============================================================================
// src/ui/canvas/placementView.js
// -----------------------------------------------------------------------------
// The single pointer state machine for the circuit canvas: picking a placed gate,
// dropping an armed or dragged palette gate, dragging control dots, Alt+click
// control editing, ruler breakpoints and hover. DOM-only; browserApp.js owns it.
// Drag/ghost visuals are delegated to the `feedback` object (BrowserUICanvas).
// =============================================================================

import { snapCell } from '../../editor/Interaction.js';
import { readoutLegend } from './readoutLegend.js';
import { gridGeometry } from '../../editor/gridGeometry.js';
import { columnUsedRows, controlOwnerAt } from '../../editor/controlEdit.js';
import { initSelectionView } from './selectionView.js';

const GEOMETRY = gridGeometry.snap;
const NO_FEEDBACK = { pointerTo() {}, update() {}, armGhost() {}, disarm() {}, setDropVisible() {} };

export function initPlacementView(app, canvas, interaction, { onPlace = () => {}, hoverCard = null, feedback = NO_FEEDBACK, openMenu = () => {} } = {}) {
  let pickOrigin = null;
  let controlDrag = null;
  const call = (name, ...args) => (typeof app[name] === 'function' ? app[name](...args) : undefined);
  const clearSelection = () => call('clearSelection');
  canvas.addEventListener('focus', () => { canvas.classList.add('focused'); });
  canvas.addEventListener('blur', () => { canvas.classList.remove('focused'); });

  // Pointer offsets are canvas pixels; the grid is laid out in unscaled world pixels.
  const toWorld = (x, y) => (typeof app.canvasToWorld === 'function' ? app.canvasToWorld(x, y) : { x, y });
  const inRuler = (world) => world.y < gridGeometry.rulerHeight;
  const cellAt = (world) => snapCell(world.x, world.y, GEOMETRY);
  // Selection pointer handling (headers, shift-click, rubber band, context menus) needs the selection API.
  const selectionView = typeof app.setSelection === 'function' ? initSelectionView(app, canvas, { toWorld, openMenu }) : null;
  const showConflict = (cell, conflict) => call('setConflictCells', conflict ? [{ column: cell.column, row: cell.row }] : []);

  // After a successful placement the gate stays selected; the palette entry is disarmed
  // unless the user armed it sticky (Shift+click) so it can be placed repeatedly.
  function finishPlace(cell) {
    if (!call('isArmSticky')) {
      if (typeof app.clearArmedEntry === 'function') app.clearArmedEntry();
      feedback.disarm();
    }
    if (typeof app.selectGate === 'function') app.selectGate(cell.column, cell.row);
    onPlace();
  }

  function placeEntry(cell, entry) {
    const result = app.placeGateFromCell(cell, entry);
    if (result.conflict) app.setStatus(result.reason);
    else finishPlace(cell);
    return result;
  }

  function dropConflict(cell) {
    const circuit = app.currentCircuit;
    if (!circuit || cell.row < 0 || cell.row >= circuit.numQubits || cell.column < 0) return true;
    if (controlDrag) {
      const used = columnUsedRows(circuit.columns[cell.column]);
      return cell.column !== controlDrag.column || used.has(cell.row);
    }
    if (pickOrigin) return interaction.moveGate(circuit, pickOrigin.column, pickOrigin.row, cell.column, cell.row).conflict;
    return interaction.previewConflict(circuit, interaction.gateEntry, cell.column, cell.row);
  }

  // Shared by canvas moves and palette drags: tracks the snapped cell and its conflict state.
  function track(world) {
    if (interaction.phase === 'idle' && !controlDrag) return;
    let cell;
    if (interaction.phase !== 'idle') {
      interaction.drag(world.x, world.y);
      cell = interaction.snap(world.x, world.y, GEOMETRY);
    } else {
      cell = cellAt(world);
    }
    const conflict = dropConflict(cell);
    if (interaction.phase !== 'idle') interaction.setDropTargetConflict(conflict);
    showConflict(cell, conflict);
  }

  function endControlDrag(world) {
    const drag = controlDrag;
    controlDrag = null;
    const cell = cellAt(world);
    if (cell.row === drag.fromRow && cell.column === drag.column) return;
    if (cell.column !== drag.column) { app.setStatus('A control stays in its gate column.'); return; }
    const result = app.moveControl(drag.column, drag.row, drag.fromRow, cell.row);
    if (!result.conflict) onPlace();
  }

  function release(world) {
    if (controlDrag) { endControlDrag(world); return; }
    const cell = interaction.snap(world.x, world.y, GEOMETRY);
    if (pickOrigin) {
      const result = app.moveGate(pickOrigin.column, pickOrigin.row, cell.column, cell.row);
      if (result.conflict) app.setStatus(result.reason);
      else if (!result.noop) onPlace();
    } else {
      const entry = app.getSelectedEntry();
      if (entry) placeEntry(cell, entry);
    }
  }

  function reset() {
    pickOrigin = null;
    controlDrag = null;
    if (selectionView) selectionView.cancel();
    if (interaction.phase !== 'idle') interaction.cancel();
    call('setConflictCells', []);
    feedback.update();
  }

  // Alt+click inside the selected gate's column: add / flip / remove a control on that row.
  function altClick(cell) {
    const selected = call('getSelectedCell');
    if (!selected || selected.column !== cell.column) {
      app.setStatus('Select a gate, then Alt+click a row in its column to edit its controls.');
      return;
    }
    if (cell.row === selected.row) return;
    const result = app.cycleControl(selected.column, selected.row, cell.row);
    if (!result.conflict) onPlace();
  }

  function capture(ev) {
    try { if (ev.pointerId !== undefined) canvas.setPointerCapture(ev.pointerId); } catch { /* synthetic pointer */ }
  }

  function onRulerDown(world) {
    // Thin top strip = breakpoint gutter (toggle); the column number seeks the debugger to "after that column".
    const rulerCell = cellAt(world);
    if (rulerCell.column < 0) return;
    if (world.y < gridGeometry.rulerStrip) {
      if (typeof app.toggleColumnBreakpoint === 'function') { app.toggleColumnBreakpoint(rulerCell.column); app.notify(); }
    } else if (typeof app.seekAfterColumn === 'function') {
      app.seekAfterColumn(rulerCell.column);
      if (typeof app.selectColumn === 'function') app.selectColumn(rulerCell.column);
    }
  }

  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    const world = toWorld(ev.offsetX, ev.offsetY);
    if (inRuler(world)) { if (!(selectionView && selectionView.ruler(ev, world))) onRulerDown(world); return; }
    if (hoverCard) hoverCard.hide();
    // A previous drag that never saw its pointerup must not block this pick.
    if (interaction.phase !== 'idle' || controlDrag) reset();
    feedback.pointerTo(ev.clientX, ev.clientY);
    const cell = cellAt(world);
    const circuit = app.currentCircuit;
    if (ev.altKey && circuit) { altClick(cell); return; }
    if (selectionView && selectionView.pointerDown(ev, world, { armed: Boolean(app.getSelectedEntry()) })) return;
    const sel = circuit ? interaction.getSelectedGate(circuit, cell.column, cell.row) : { conflict: true };
    const owner = circuit && sel.conflict ? controlOwnerAt(circuit.columns[cell.column], cell.row) : null;
    const paletteEntry = app.getSelectedEntry();
    if (owner) {
      controlDrag = { column: cell.column, row: owner.target, fromRow: cell.row };
      call('selectGate', cell.column, owner.target);
      capture(ev);
    } else if (!sel.conflict) {
      capture(ev);
      interaction.pick({ name: sel.gate.name }, world.x, world.y);
      pickOrigin = { column: cell.column, row: cell.row };
    } else if (paletteEntry) {
      capture(ev);
      interaction.pick(paletteEntry, world.x, world.y);
      interaction.snap(world.x, world.y, GEOMETRY);
    } else if (selectionView) {
      selectionView.beginBand(ev, world);
    } else {
      clearSelection();
    }
    feedback.update();
  });

  canvas.addEventListener('pointermove', (ev) => {
    const world = toWorld(ev.offsetX, ev.offsetY);
    feedback.pointerTo(ev.clientX, ev.clientY);
    feedback.setDropVisible(true);
    if (selectionView) selectionView.move(world);
    track(world);
    call('setPointer', ev.offsetX, ev.offsetY);
    updateHover(ev, world);
    feedback.update();
  });

  canvas.addEventListener('pointerleave', () => {
    if (hoverCard) hoverCard.hide();
    setHover(null);
    setRulerHover(null);
  });

  // The ghost breakpoint dot follows the pointer over the strip only.
  function setRulerHover(column) {
    const value = column !== null && column >= 0 ? column : null;
    if (typeof app.setRulerHover !== 'function' || app.getRulerHover() === value) return;
    app.setRulerHover(value);
    app.draw();
  }

  function setHover(cell) {
    const previous = typeof app.getHoverCell === 'function' ? app.getHoverCell() : null;
    const same = (previous === null && cell === null) || (previous && cell && previous.column === cell.column && previous.row === cell.row);
    if (same) return;
    app.setHoverCell(cell);
    app.draw();
  }

  // Client-pixel box of a grid cell, so the hover card can sit beside the gate instead of on it.
  function cellAnchor(cell) {
    const rect = typeof canvas.getBoundingClientRect === 'function' ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
    const k = typeof app.viewScale === 'number' ? app.viewScale : 1;
    const left = rect.left + (gridGeometry.labelGutter + cell.column * gridGeometry.colPitch) * k;
    const top = rect.top + (gridGeometry.rulerHeight + cell.row * gridGeometry.rowPitch) * k;
    return { left, top, right: left + gridGeometry.colWidth * k, bottom: top + gridGeometry.rowHeight * k };
  }

  // Pointer over a row's end-of-row readouts: show the legend card (with that row's values) instead of a gate card.
  function readoutHover(ev, world) {
    const readouts = typeof app.currentReadouts === 'function' ? app.currentReadouts() : null;
    const circuit = app.currentCircuit;
    if (!readouts || !hoverCard || inRuler(world)) return false;
    const columns = Math.max(circuit.columns.length, gridGeometry.minColumns);
    const left = gridGeometry.gridEndX(columns);
    const row = Math.floor((world.y - gridGeometry.rulerHeight) / gridGeometry.rowPitch);
    if (world.x < left || world.x > left + gridGeometry.readoutGutter || row < 0 || row >= circuit.numQubits) return false;
    setHover(null);
    const rect = typeof canvas.getBoundingClientRect === 'function' ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
    const k = typeof app.viewScale === 'number' ? app.viewScale : 1;
    const top = rect.top + (gridGeometry.rulerHeight + row * gridGeometry.rowPitch) * k;
    const box = { left: rect.left + left * k, top, right: rect.left + (left + gridGeometry.readoutGutter) * k, bottom: top + gridGeometry.rowHeight * k };
    canvas.style.cursor = '';
    hoverCard.point({ legend: readoutLegend(row, readouts) }, `readout,${row}`, ev.clientX, ev.clientY, box);
    return true;
  }

  // Highlights the gate under the pointer and (after a rest) shows its hover card.
  function updateHover(ev, world) {
    if (interaction.phase !== 'idle' || controlDrag || typeof app.setHoverCell !== 'function' || !app.currentCircuit) return;
    canvas.style.cursor = inRuler(world) ? 'pointer' : '';
    setRulerHover(inRuler(world) && world.y < gridGeometry.rulerStrip ? cellAt(world).column : null);
    if (readoutHover(ev, world)) return;
    let hit = null;
    if (!inRuler(world)) {
      const cell = cellAt(world);
      const sel = interaction.getSelectedGate(app.currentCircuit, cell.column, cell.row);
      if (!sel.conflict) hit = { cell, gate: sel.gate };
    }
    setHover(hit ? { column: hit.cell.column, row: hit.cell.row } : null);
    if (hoverCard) hoverCard.point(hit ? hit.gate : null, hit ? `${hit.cell.column},${hit.cell.row}` : null, ev.clientX, ev.clientY, hit ? cellAnchor(hit.cell) : null);
  }

  canvas.addEventListener('pointerup', (ev) => {
    if (selectionView && selectionView.up(toWorld(ev.offsetX, ev.offsetY))) { pickOrigin = null; feedback.update(); return; }
    if (interaction.phase === 'idle' && !controlDrag) { pickOrigin = null; return; }
    // Released outside the canvas (pointer capture keeps delivering the event): cancel the drag.
    const outside = ev.offsetX < 0 || ev.offsetY < 0 || ev.offsetX > canvas.clientWidth || ev.offsetY > canvas.clientHeight;
    if (!outside) release(toWorld(ev.offsetX, ev.offsetY));
    reset();
  });

  canvas.addEventListener('pointercancel', reset);
  canvas.addEventListener('lostpointercapture', reset);

  // Palette drag: the same state machine, fed with client coordinates from the document.
  const localOf = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top, inside: clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom };
  };
  const beginPaletteDrag = (entry, clientX, clientY) => {
    reset();
    feedback.armGhost(entry, clientX, clientY);
    interaction.pick(entry, 0, 0);
    feedback.setDropVisible(false);
    feedback.update();
  };
  const movePaletteDrag = (clientX, clientY) => {
    if (interaction.phase === 'idle') return;
    const local = localOf(clientX, clientY);
    feedback.pointerTo(clientX, clientY);
    feedback.setDropVisible(local.inside);
    if (local.inside) track(toWorld(local.x, local.y));
    else call('setConflictCells', []);
    feedback.update();
  };
  const endPaletteDrag = (clientX, clientY) => {
    if (interaction.phase === 'idle') return;
    const local = localOf(clientX, clientY);
    const world = toWorld(local.x, local.y);
    if (local.inside && !inRuler(world)) release(world);
    else { if (typeof app.clearArmedEntry === 'function') app.clearArmedEntry(); feedback.disarm(); }
    reset();
  };

  // Keyboard cursor: moves over empty cells too and selects a gate only where one exists.
  let cursor = { column: 0, row: 0 };

  // Keyboard actions; keys are bound to these through the command registry.
  const moveCursor = (dx, dy) => {
    const circuit = app.currentCircuit;
    if (!circuit || circuit.columns.length === 0) return;
    const from = app.getSelectedCell() ?? cursor;
    const newColumn = Math.max(0, Math.min(circuit.columns.length - 1, from.column + dx));
    const newRow = Math.max(0, Math.min(circuit.numQubits - 1, from.row + dy));
    cursor = { column: newColumn, row: newRow };
    // An empty cell is a valid cursor position; selectGate then just clears the gate selection.
    app.selectGate(newColumn, newRow);
    // Show the keyboard cursor on the canvas (hover styling), including on empty cells.
    app.setHoverCell(cursor);
    app.draw();
  };

  const deleteSelected = () => {
    const cell = app.getSelectedCell();
    if (!cell) return;
    const result = app.deleteGate(cell.column, cell.row);
    if (result.conflict) app.setStatus(result.reason);
    else clearSelection();
  };

  const placeArmed = () => {
    const entry = app.getSelectedEntry();
    if (!entry) return;
    placeEntry(app.getSelectedCell() ?? cursor, entry);
  };

  return { openContextMenu: selectionView ? selectionView.openForSelection : () => {}, moveCursor, deleteSelected, placeArmed, cancel: reset, beginPaletteDrag, movePaletteDrag, endPaletteDrag };
}

export { initPlacementView as placementView };
