// =============================================================================
// src/ui/canvas/_placementView.js
// -----------------------------------------------------------------------------
// The single pointer state machine for the circuit canvas: picking a placed gate,
// dropping an armed or dragged palette gate, dragging control dots, Alt+click
// control editing, ruler breakpoints and hover. DOM-only; browserApp.js owns it.
// Drag/ghost visuals are delegated to the `feedback` object (BrowserUICanvas).
// =============================================================================

import { snapCell } from '../../editor/Interaction.js';
import { readoutLegend, deferredReadoutLegend } from './readoutLegend.js';
import { gridGeometry } from '../../editor/gridGeometry.js';
import { controlOwnerAt } from '../../editor/_controlEdit.js'; import { blockedAt } from '../../editor/_placement.js';
import { hitTest, gridDims, gateAt } from '../../editor/hitTest.js';
import { cellRegionInfo, rulerHoverInfo, rowLabelHoverInfo } from './regionHoverInfo.js';
import { initSelectionView } from './_selectionView.js';
import { viewportOf, stickyOffsets } from './_stickyGutters.js';
import { initBoxOpen } from './_boxOpen.js';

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
      const used = blockedAt(circuit, cell.column);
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

  // Breakpoint strip and debugger seeking exist only when the optional debugger leaf is present.
  const debuggerPresent = () => typeof app.hasDebugger !== 'function' || app.hasDebugger();

  function onRulerDown(world) {
    if (!debuggerPresent()) return;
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
    const rawWorld = toWorld(ev.offsetX, ev.offsetY);
    const world = unpinLabels(rawWorld);
    if (typeof app.enableHeavyReadouts === 'function' && readoutsDeferred() && readoutRowAt(rawWorld) >= 0) { app.enableHeavyReadouts(); return; }
    // Clicking a row's readouts selects that row (its Details card); the pinned label gutter never hits hidden cells.
    const readoutRow = app.currentCircuit && typeof app.selectRow === 'function' && !readoutsDeferred() ? readoutRowAt(rawWorld) : -1;
    if (readoutRow >= 0) { app.selectRow(readoutRow, { extend: ev.shiftKey === true }); return; }
    if (inRuler(world)) { if (!(selectionView && selectionView.ruler(ev, world))) onRulerDown(world); return; }
    if (hoverCard) hoverCard.hide();
    // A previous drag that never saw its pointerup must not block this pick.
    if (interaction.phase !== 'idle' || controlDrag) reset();
    feedback.pointerTo(ev.clientX, ev.clientY);
    const cell = cellAt(world);
    const circuit = app.currentCircuit;
    if (ev.altKey && circuit) { altClick(cell); return; }
    if (selectionView && selectionView.pointerDown(ev, world, { armed: Boolean(app.getSelectedEntry()) })) return;
    const sel = circuit ? selectedAt(circuit, cell) : { conflict: true };
    const owner = circuit && sel.conflict ? controlOwnerAt(circuit.columns[cell.column], cell.row) : null;
    const paletteEntry = app.getSelectedEntry();
    if (owner) {
      controlDrag = { column: cell.column, row: owner.target, fromRow: cell.row };
      call('selectGate', cell.column, owner.target);
      capture(ev);
    } else if (!sel.conflict) {
      capture(ev);
      interaction.pick({ name: sel.gate.name }, world.x, world.y);
      pickOrigin = { column: sel.column, row: cell.row };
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
    const world = unpinLabels(toWorld(ev.offsetX, ev.offsetY));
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
    if (!debuggerPresent() || typeof app.setRulerHover !== 'function' || app.getRulerHover() === value) return;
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

  // Readouts above the dense limit are "not computed": the gutter shows dashes and a click computes them.
  const readoutsDeferred = () => typeof app.readoutsDeferred === 'function' && app.readoutsDeferred();

  // World x where the (possibly pinned) readout gutter starts, and the world width of the pinned label gutter.
  function gutterEdges() {
    const k = typeof app.viewScale === 'number' && app.viewScale > 0 ? app.viewScale : 1;
    const natural = gridGeometry.gridEndX(gridDims(app.currentCircuit, gridGeometry.minColumns).numColumns);
    const off = stickyOffsets(viewportOf(canvas), { labelWidth: gridGeometry.labelGutter * k, readoutLeft: natural * k, readoutWidth: gridGeometry.readoutGutter * k });
    return { readoutLeft: natural + off.readoutDx / k, labelShift: off.labelDx / k, labelRight: off.labelDx > 0 ? off.labelDx / k + gridGeometry.labelGutter : 0 };
  }

  // The pinned label gutter floats over scrolled columns: a point on it maps to the same spot of the unscrolled gutter.
  function unpinLabels(world) {
    if (!app.currentCircuit) return world;
    const { labelShift, labelRight } = gutterEdges();
    return labelRight > 0 && world.x >= labelShift && world.x < labelRight ? { x: world.x - labelShift, y: world.y } : world;
  }

  // Row whose readout gutter contains `world`, or -1.
  function readoutRowAt(world) {
    const circuit = app.currentCircuit;
    if (!circuit || inRuler(world)) return -1;
    const left = gutterEdges().readoutLeft;
    const row = Math.floor((world.y - gridGeometry.rulerHeight) / gridGeometry.rowPitch);
    if (world.x < left || world.x > left + gridGeometry.readoutGutter || row < 0 || row >= circuit.numQubits) return -1;
    return row;
  }

  function readoutHover(ev, world) {
    const deferred = readoutsDeferred();
    const readouts = deferred || typeof app.currentReadouts !== 'function' ? null : app.currentReadouts();
    if ((!readouts && !deferred) || !hoverCard) return false;
    const row = readoutRowAt(world);
    if (row < 0) return false;
    const left = gutterEdges().readoutLeft;
    setHover(null);
    const rect = typeof canvas.getBoundingClientRect === 'function' ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
    const k = typeof app.viewScale === 'number' ? app.viewScale : 1;
    const top = rect.top + (gridGeometry.rulerHeight + row * gridGeometry.rowPitch) * k;
    const box = { left: rect.left + left * k, top, right: rect.left + (left + gridGeometry.readoutGutter) * k, bottom: top + gridGeometry.rowHeight * k };
    canvas.style.cursor = 'pointer'; // a click computes (deferred) or selects the row
    hoverCard.point({ legend: deferred ? deferredReadoutLegend(row) : readoutLegend(row, readouts) }, `readout,${row}`, ev.clientX, ev.clientY, box);
    return true;
  }

  // Client-pixel box of a world-space rectangle (for ruler and row-label hover cards).
  function worldBox(x, y, w, h) {
    const rect = typeof canvas.getBoundingClientRect === 'function' ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
    const k = typeof app.viewScale === 'number' ? app.viewScale : 1;
    return { left: rect.left + x * k, top: rect.top + y * k, right: rect.left + (x + w) * k, bottom: rect.top + (y + h) * k };
  }

  // Ruler strip / number and row label hover; returns true when a card was requested.
  function headerHover(ev, world) {
    const circuit = app.currentCircuit;
    const hit = hitTest(world.x, world.y, gridDims(circuit));
    const g = gridGeometry;
    if (hit.region === 'ruler' && debuggerPresent() && hit.column >= 0) {
      const strip = hit.zone === 'breakpoint';
      const box = worldBox(g.labelGutter + hit.column * g.colPitch, strip ? 0 : g.rulerStrip, g.colWidth, strip ? g.rulerStrip : g.rulerHeight - g.rulerStrip);
      hoverCard.point({ legend: rulerHoverInfo(hit.zone, hit.column) }, `ruler,${hit.zone},${hit.column}`, ev.clientX, ev.clientY, box);
      return true;
    }
    if (hit.region === 'rowLabel') {
      hoverCard.point({ legend: rowLabelHoverInfo(hit.row) }, `label,${hit.row}`, ev.clientX, ev.clientY, worldBox(0, g.rulerHeight + hit.row * g.rowPitch, g.labelGutter, g.rowHeight));
      return true;
    }
    return false;
  }

  // Gate at a cell (expanded-box span cells included; `column` is the anchor), else the conflict result.
  const selectedAt = (circuit, cell) => {
    const f = gateAt(circuit, cell.column, cell.row);
    return f ? { gate: f.gate, column: f.column, row: cell.row, conflict: false } : interaction.getSelectedGate(circuit, cell.column, cell.row);
  };

  // Highlights the gate under the pointer and (after a rest) shows its hover card.
  function updateHover(ev, world) {
    if (interaction.phase !== 'idle' || controlDrag || typeof app.setHoverCell !== 'function' || !app.currentCircuit) return;
    canvas.style.cursor = inRuler(world) && (debuggerPresent() || world.y >= gridGeometry.rulerStrip) ? 'pointer' : '';
    setRulerHover(debuggerPresent() && inRuler(world) && world.y < gridGeometry.rulerStrip ? cellAt(world).column : null);
    if (readoutHover(ev, world)) return;
    if (hoverCard && headerHover(ev, world)) { setHover(null); return; }
    let hit = null;
    let legend = null;
    if (!inRuler(world)) {
      const cell = cellAt(world);
      const sel = selectedAt(app.currentCircuit, cell);
      if (!sel.conflict) hit = { cell, gate: sel.gate, anchor: sel.column };
      else if (hoverCard) legend = cellRegionInfo(app.currentCircuit, cell, app.getSelectedEntry());
      if (legend) hit = { cell, gate: { legend } };
    }
    setHover(hit && !legend ? { column: hit.cell.column, row: hit.cell.row } : null);
    if (!hoverCard) return;
    const context = hit ? { column: hit.anchor ?? hit.cell.column, subcircuits: app.currentCircuit.subcircuits } : null;
    hoverCard.point(hit ? hit.gate : null, hit ? `${hit.cell.column},${hit.cell.row}${legend ? ',x' : ''}` : null, ev.clientX, ev.clientY, hit ? cellAnchor(hit.cell) : null, context);
  }

  canvas.addEventListener('pointerup', (ev) => {
    if (selectionView && selectionView.up(toWorld(ev.offsetX, ev.offsetY))) { pickOrigin = null; feedback.update(); return; }
    if (interaction.phase === 'idle' && !controlDrag) { pickOrigin = null; return; }
    // Released outside the canvas (pointer capture keeps delivering the event): cancel the drag.
    const outside = ev.offsetX < 0 || ev.offsetY < 0 || ev.offsetX > canvas.clientWidth || ev.offsetY > canvas.clientHeight;
    if (!outside) release(toWorld(ev.offsetX, ev.offsetY));
    reset();
  });

  initBoxOpen(app, canvas, interaction, (ev) => cellAt(unpinLabels(toWorld(ev.offsetX, ev.offsetY))));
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

  // Keyboard cursor (kept by the controller so the renderer draws it): moves over empty cells too,
  // may go one column past the last (placing there appends a column), and selects a gate only where one exists.
  const cursorCell = () => app.getSelectedCell() ?? app.getCursor?.() ?? { column: 0, row: 0 };

  // Keyboard actions; keys are bound to these through the command registry.
  const moveCursor = (dx, dy) => {
    const circuit = app.currentCircuit;
    if (!circuit) return;
    const from = cursorCell();
    app.setCursor({
      column: Math.max(0, Math.min(gridDims(circuit).numColumns, from.column + dx)),
      row: Math.max(0, Math.min(circuit.numQubits - 1, from.row + dy)),
    });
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
    placeEntry(cursorCell(), entry);
  };

  return { openContextMenu: selectionView ? selectionView.openForSelection : () => {}, moveCursor, deleteSelected, placeArmed, cancel: reset, beginPaletteDrag, movePaletteDrag, endPaletteDrag };
}

