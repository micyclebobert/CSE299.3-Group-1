import { snapCell } from '../editor/Interaction.js';
import { isEditableTarget } from './isEditableTarget.js';
import { gridGeometry } from '../editor/gridGeometry.js';

const GEOMETRY = gridGeometry.snap;

export function initPlacementView(app, canvas, interaction, { onPlace = () => {} } = {}) {
  let pickOrigin = null;
  const clearSelection = () => {
    if (typeof app.clearSelection === 'function') app.clearSelection();
  };
  canvas.addEventListener('focus', () => { canvas.classList.add('focused'); });
  canvas.addEventListener('blur', () => { canvas.classList.remove('focused'); });

  // Pointer offsets are canvas pixels; the grid is laid out in unscaled world pixels.
  const toWorld = (ev) => (typeof app.canvasToWorld === 'function' ? app.canvasToWorld(ev.offsetX, ev.offsetY) : { x: ev.offsetX, y: ev.offsetY });

  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    // A previous drag that never saw its pointerup must not block this pick.
    if (interaction.phase !== 'idle') { interaction.cancel(); pickOrigin = null; }
    const paletteEntry = app.getSelectedEntry();
    const world = toWorld(ev);
    const cell = snapCell(world.x, world.y, GEOMETRY);
    let hasGate = false;
    let pickedGate = null;
    if (typeof interaction.getSelectedGate === 'function' && app.currentCircuit) {
      const sel = interaction.getSelectedGate(app.currentCircuit, cell.column, cell.row);
      hasGate = !sel.conflict;
      if (hasGate) pickedGate = sel.gate;
    }
    if (hasGate || paletteEntry) {
      try { if (ev.pointerId !== undefined) canvas.setPointerCapture(ev.pointerId); } catch { /* synthetic pointer */ }
    }
    if (hasGate) {
      interaction.pick({ name: pickedGate.name }, world.x, world.y);
      pickOrigin = { column: cell.column, row: cell.row };
    } else if (paletteEntry) {
      interaction.pick(paletteEntry, world.x, world.y);
      pickOrigin = null;
    } else {
      clearSelection();
      pickOrigin = null;
    }
  });

  canvas.addEventListener('pointermove', (ev) => {
    const world = toWorld(ev);
    if (interaction.phase !== 'idle') interaction.drag(world.x, world.y);
    app.setPointer(ev.offsetX, ev.offsetY);
  });

  canvas.addEventListener('pointerup', (ev) => {
    if (interaction.phase === 'idle') {
      pickOrigin = null;
      return;
    }
    // Released outside the canvas (pointer capture keeps delivering the event): cancel the drag.
    if (ev.offsetX < 0 || ev.offsetY < 0 || ev.offsetX > canvas.clientWidth || ev.offsetY > canvas.clientHeight) {
      pickOrigin = null;
      interaction.cancel();
      return;
    }
    const world = toWorld(ev);
    const cell = interaction.snap(world.x, world.y, GEOMETRY);
    if (pickOrigin) {
      const result = app.moveGate(pickOrigin.column, pickOrigin.row, cell.column, cell.row);
      if (result.conflict) {
        app.setStatus(result.reason);
      } else if (!result.noop) {
        onPlace();
      }
    } else {
      const entry = app.getSelectedEntry();
      if (entry) {
        const result = app.placeGateFromCell(cell, entry);
        if (result.conflict) {
          app.setStatus(result.reason);
        } else {
          clearSelection();
          onPlace();
        }
      }
    }
    pickOrigin = null;
    interaction.cancel();
  });

  const abortDrag = () => {
    if (interaction.phase !== 'idle') interaction.cancel();
    pickOrigin = null;
  };
  canvas.addEventListener('pointercancel', abortDrag);
  canvas.addEventListener('lostpointercapture', abortDrag);

  // Keyboard cursor: moves over empty cells too and selects a gate only where one exists.
  let cursor = { column: 0, row: 0 };

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', (ev) => {
      if (isEditableTarget(ev, { includeButtons: true }) || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const key = ev.key;
      if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
        ev.preventDefault();
        const circuit = app.currentCircuit;
        if (!circuit || circuit.columns.length === 0) return;
        const from = app.getSelectedCell() ?? cursor;
        const newColumn = Math.max(0, Math.min(circuit.columns.length - 1, from.column + (key === 'ArrowRight') - (key === 'ArrowLeft')));
        const newRow = Math.max(0, Math.min(circuit.numQubits - 1, from.row + (key === 'ArrowDown') - (key === 'ArrowUp')));
        cursor = { column: newColumn, row: newRow };
        // An empty cell is a valid cursor position; selectGate then just clears the gate selection.
        app.selectGate(newColumn, newRow);
        // Show the keyboard cursor on the canvas (hover styling), including on empty cells.
        app.setHoverCell(cursor);
        app.draw();
      } else if (key === 'Escape') {
        abortDrag();
      } else if (key === 'Delete' || key === 'Backspace') {
        ev.preventDefault();
        const cell = app.getSelectedCell();
        if (cell) {
          const result = app.deleteGate(cell.column, cell.row);
          if (result.conflict) {
            app.setStatus(result.reason);
          } else {
            clearSelection();
          }
        }
      } else if (key === 'Enter' || key === ' ') {
        ev.preventDefault();
        const entry = app.getSelectedEntry();
        if (entry) {
          const cell = app.getSelectedCell() ?? cursor;
          const result = app.placeGateFromCell(cell, entry);
          if (result.conflict) {
            app.setStatus(result.reason);
          } else {
            clearSelection();
            onPlace();
          }
        }
      }
    });
  }
}

export { initPlacementView as placementView };
