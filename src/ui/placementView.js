import { snapCell } from '../editor/Interaction.js';
import { isEditableTarget } from './isEditableTarget.js';

const GEOMETRY = { colPitch: 80, rowPitch: 48, colOffset: 80, rowOffset: 20 };

export function initPlacementView(app, canvas, interaction, { onPlace = () => {} } = {}) {
  let pickOrigin = null;
  const clearSelection = () => {
    if (typeof app.clearSelection === 'function') app.clearSelection();
  };
  canvas.addEventListener('focus', () => { canvas.classList.add('focused'); });
  canvas.addEventListener('blur', () => { canvas.classList.remove('focused'); });

  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    const paletteEntry = app.getSelectedEntry();
    const cell = snapCell(ev.offsetX, ev.offsetY, GEOMETRY);
    let hasGate = false;
    let pickedGate = null;
    if (typeof interaction.getSelectedGate === 'function' && app.currentCircuit) {
      const sel = interaction.getSelectedGate(app.currentCircuit, cell.column, cell.row);
      hasGate = !sel.conflict;
      if (hasGate) pickedGate = sel.gate;
    }
    if (hasGate) {
      interaction.pick({ name: pickedGate.name }, ev.offsetX, ev.offsetY);
      pickOrigin = { column: cell.column, row: cell.row };
    } else if (paletteEntry) {
      interaction.pick(paletteEntry, ev.offsetX, ev.offsetY);
      pickOrigin = null;
    } else {
      clearSelection();
      pickOrigin = null;
    }
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (interaction.phase !== 'idle') interaction.drag(ev.offsetX, ev.offsetY);
    app.setPointer(ev.offsetX, ev.offsetY);
  });

  canvas.addEventListener('pointerup', (ev) => {
    if (interaction.phase === 'idle') {
      pickOrigin = null;
      return;
    }
    const cell = interaction.snap(ev.offsetX, ev.offsetY, GEOMETRY);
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

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', (ev) => {
      if (isEditableTarget(ev, { includeButtons: true }) || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const key = ev.key;
      if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
        ev.preventDefault();
        const cell = app.getSelectedCell() ?? { column: 0, row: 0 };
        let newColumn = cell.column;
        let newRow = cell.row;
        if (key === 'ArrowLeft') newColumn -= 1;
        if (key === 'ArrowRight') newColumn += 1;
        if (key === 'ArrowUp') newRow -= 1;
        if (key === 'ArrowDown') newRow += 1;
        const result = app.selectGate(newColumn, newRow);
        if (result.conflict) {
          app.setStatus(result.reason);
        }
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
          const cell = app.getSelectedCell() ?? { column: 0, row: 0 };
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
