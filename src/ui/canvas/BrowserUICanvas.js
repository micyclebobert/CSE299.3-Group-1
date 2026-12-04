// =============================================================================
// src/ui/canvas/BrowserUICanvas.js
// -----------------------------------------------------------------------------
// Canvas pointer interaction, zoom/pan, and drag/drop feedback for the circuit
// editor. DOM-only; imported exclusively by browserApp.js.
// =============================================================================

import { gateSymbol } from '../../canvas/_gateSymbols.js';
import { gridGeometry } from '../../editor/gridGeometry.js';

const ZOOM_STEP = 0.2;
const MIN_SCALE = 0.4;
const MAX_SCALE = 3;
const GHOST_SIZE = { w: 76, h: 44 };
const DROP_SIZE = { w: 76, h: 44 };

export function BrowserUICanvas(app, canvas, interaction) {
  const appEl = document.getElementById('app');
  if (!appEl || !canvas) return {};

  const ghostEl = document.createElement('div');
  ghostEl.id = 'drag-ghost';
  ghostEl.style.position = 'fixed';
  ghostEl.style.pointerEvents = 'none';
  ghostEl.style.display = 'none';
  ghostEl.style.border = '2px dashed var(--simqc-accent)';
  ghostEl.style.background = 'rgba(77, 170, 252, 0.15)';
  ghostEl.style.width = GHOST_SIZE.w + 'px';
  ghostEl.style.height = GHOST_SIZE.h + 'px';
  ghostEl.style.zIndex = '50';
  appEl.appendChild(ghostEl);

  const dropEl = document.createElement('div');
  dropEl.id = 'drop-target';
  dropEl.style.position = 'fixed';
  dropEl.style.pointerEvents = 'none';
  dropEl.style.display = 'none';
  dropEl.style.border = '2px solid var(--simqc-danger)';
  dropEl.style.background = 'rgba(244, 135, 113, 0.15)';
  dropEl.style.zIndex = '49';
  appEl.appendChild(dropEl);

  let scale = 1;
  let pointerClient = { x: 0, y: 0 };
  let armedEntry = null;
  let dropVisible = true;

  function canvasToClient(localX, localY) {
    const rect = canvas.getBoundingClientRect();
    return { x: rect.left + localX * scale, y: rect.top + localY * scale };
  }

  function styleGhost(symbol, w, h) {
    if (symbol) {
      ghostEl.style.border = 'none';
      ghostEl.style.background = 'transparent';
      ghostEl.style.color = 'rgba(230, 230, 230, 0.45)';
      ghostEl.style.fontSize = (30 * scale) + 'px';
      ghostEl.style.fontWeight = 'bold';
      ghostEl.style.textAlign = 'center';
      ghostEl.style.textBaseline = 'middle';
      ghostEl.style.display = 'flex';
      ghostEl.style.alignItems = 'center';
      ghostEl.style.justifyContent = 'center';
      ghostEl.style.lineHeight = h + 'px';
      ghostEl.textContent = symbol;
    } else {
      ghostEl.style.border = '2px dashed var(--simqc-accent)';
      ghostEl.style.background = 'rgba(77, 170, 252, 0.15)';
      ghostEl.style.color = '';
      ghostEl.style.fontSize = '';
      ghostEl.style.fontWeight = '';
      ghostEl.style.textAlign = '';
      ghostEl.style.textBaseline = '';
      ghostEl.style.display = 'block';
      ghostEl.style.alignItems = '';
      ghostEl.style.justifyContent = '';
      ghostEl.style.lineHeight = '';
      ghostEl.textContent = '';
    }
    ghostEl.style.width = w + 'px';
    ghostEl.style.height = h + 'px';
  }

  function styleDrop(symbol, conflict, w, h) {
    if (symbol) {
      dropEl.style.border = 'none';
      dropEl.style.background = 'transparent';
      dropEl.style.color = conflict ? 'rgba(244, 135, 113, 0.55)' : 'rgba(230, 230, 230, 0.45)';
      dropEl.style.fontSize = (30 * scale) + 'px';
      dropEl.style.fontWeight = 'bold';
      dropEl.style.textAlign = 'center';
      dropEl.style.textBaseline = 'middle';
      dropEl.style.display = 'flex';
      dropEl.style.alignItems = 'center';
      dropEl.style.justifyContent = 'center';
      dropEl.style.lineHeight = h + 'px';
      dropEl.textContent = symbol;
    } else {
      dropEl.style.border = '2px solid ' + (conflict ? 'var(--simqc-danger)' : 'var(--simqc-success)');
      dropEl.style.background = conflict ? 'rgba(244, 135, 113, 0.2)' : 'rgba(137, 209, 133, 0.2)';
      dropEl.style.color = '';
      dropEl.style.fontSize = '';
      dropEl.style.fontWeight = '';
      dropEl.style.textAlign = '';
      dropEl.style.textBaseline = '';
      dropEl.style.display = 'block';
      dropEl.style.alignItems = '';
      dropEl.style.justifyContent = '';
      dropEl.style.lineHeight = '';
      dropEl.textContent = '';
    }
    dropEl.style.width = w + 'px';
    dropEl.style.height = h + 'px';
  }

  function armGhost(entry, clientX, clientY) {
    if (interaction.phase !== 'idle' && typeof interaction.cancel === 'function') {
      interaction.cancel();
    }
    armedEntry = entry || null;
    if (Number.isFinite(clientX) && Number.isFinite(clientY)) {
      pointerClient = { x: clientX, y: clientY };
    }
    updateDragFeedback();
    return armedEntry;
  }

  // Zoom is a render scale owned by the app (no CSS transform), so drawing, hit-testing and the
  // drop overlay all share one coordinate system. The panel scrolls when the grid outgrows it.
  function applyZoomPan() {
    app.setViewScale(scale);
  }

  function zoomAt(delta) {
    const next = Math.min(Math.max(Math.round((scale + delta) * 100) / 100, MIN_SCALE), MAX_SCALE);
    if (next === scale) return;
    scale = next;
    applyZoomPan();
    app.draw();
    updateDragFeedback();
  }

    function updateDragFeedback() {
    const PHASE_IDLE = 'idle';
    const phase = interaction.phase;
    const armed = armedEntry !== null;
    if (phase === PHASE_IDLE && !armed) {
      ghostEl.style.display = 'none';
      dropEl.style.display = 'none';
      interaction.releasePointerCapture();
      return;
    }
    if (phase === PHASE_IDLE) {
      dropEl.style.display = 'none';
    }
    const activeEntry = interaction.gateEntry || armedEntry;
    // A subcircuit box is shown at full height; its top row is the one under the pointer.
    const span = activeEntry && activeEntry.subcircuit === true && Number.isInteger(activeEntry.rowSpan) ? activeEntry.rowSpan : 1;
    const gw = GHOST_SIZE.w * scale;
    const gh = (GHOST_SIZE.h + (span - 1) * gridGeometry.rowPitch) * scale;
    const symbol = activeEntry ? gateSymbol(activeEntry.name) : null;
    styleGhost(symbol, gw, gh);
    ghostEl.style.left = (pointerClient.x - gw / 2) + 'px';
    ghostEl.style.top = (pointerClient.y - (GHOST_SIZE.h * scale) / 2) + 'px';
    const dt = interaction.dropTarget;
    const circuit = app.currentCircuit;
    const validCell = phase !== PHASE_IDLE
      && dropVisible
      && dt
      && Number.isInteger(dt.column) && dt.column >= 0
      && Number.isInteger(dt.row) && dt.row >= 0
      && circuit && dt.row < circuit.numQubits;
    if (validCell) {
      const centre = gridGeometry.cellCenter(dt.column, dt.row);
      const cell = canvasToClient(centre.x, centre.y);
      const dw = DROP_SIZE.w * scale;
      const dh = (DROP_SIZE.h + (span - 1) * gridGeometry.rowPitch) * scale;
      styleDrop(symbol, dt.conflict, dw, dh);
      dropEl.style.left = (cell.x - dw / 2) + 'px';
      dropEl.style.top = (cell.y - (DROP_SIZE.h * scale) / 2) + 'px';
    } else {
      dropEl.style.display = 'none';
    }
  }

  // Ctrl+wheel (also what a trackpad pinch sends) zooms; a plain wheel scrolls the panel.
  canvas.addEventListener('wheel', (ev) => {
    if (!ev.ctrlKey) return;
    ev.preventDefault();
    zoomAt(ev.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP);
  }, { passive: false });

  // Keyboard zoom/disarm are commands (see ui/commands); these are the actions they call.
  const zoomIn = () => { zoomAt(ZOOM_STEP); };
  const zoomOut = () => { zoomAt(-ZOOM_STEP); };
  const zoomReset = () => { scale = 1; applyZoomPan(); app.draw(); updateDragFeedback(); };
  // Pointer feedback only: placementView owns the pointer state machine and calls these.
  const pointerTo = (clientX, clientY) => {
    if (Number.isFinite(clientX) && Number.isFinite(clientY)) pointerClient = { x: clientX, y: clientY };
  };
  const setDropVisible = (visible) => { dropVisible = visible !== false; };
  const disarm = () => {
    if (armedEntry === null) return;
    armedEntry = null;
    updateDragFeedback();
  };

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('pointermove', (ev) => {
      if (armedEntry === null) return;
      pointerClient = { x: ev.clientX, y: ev.clientY };
      updateDragFeedback();
    });
  }

  return { updateDragFeedback, update: updateDragFeedback, pointerTo, setDropVisible, armGhost, applyZoomPan, zoomAt, zoomIn, zoomOut, zoomReset, disarm, getScale: () => scale, getPan: () => ({ x: 0, y: 0 }) };
}

