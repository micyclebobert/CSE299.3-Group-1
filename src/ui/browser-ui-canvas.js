// =============================================================================
// src/ui/browser-ui-canvas.js
// -----------------------------------------------------------------------------
// Canvas pointer interaction, zoom/pan, and drag/drop feedback for the circuit
// editor. DOM-only; imported exclusively by browserApp.js.
// =============================================================================

const ZOOM_STEP = 0.2;
const MIN_SCALE = 0.4;
const MAX_SCALE = 3;
const GHOST_SIZE = { w: 76, h: 44 };
const DROP_SIZE = { w: 76, h: 44 };

export function initCanvasInteraction(app, canvas, interaction, onPlace) {
  const appEl = document.getElementById('app');
  if (!appEl || !canvas) return {};

  const ghostEl = document.createElement('div');
  ghostEl.id = 'drag-ghost';
  ghostEl.style.position = 'absolute';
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
  dropEl.style.position = 'absolute';
  dropEl.style.pointerEvents = 'none';
  dropEl.style.display = 'none';
  dropEl.style.border = '2px solid var(--simqc-danger)';
  dropEl.style.background = 'rgba(244, 135, 113, 0.15)';
  dropEl.style.zIndex = '49';
  appEl.appendChild(dropEl);

  let scale = 1;
  let panX = 0;
  let panY = 0;

  function applyZoomPan() {
    canvas.style.transformOrigin = '0 0';
    canvas.style.transform = `scale(${scale}) translate(${panX}px, ${panY}px)`;
  }

  function zoomAt(delta, clientX, clientY) {
    const next = Math.min(Math.max(scale + delta, MIN_SCALE), MAX_SCALE);
    if (next === scale) return;
    const rect = canvas.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    panX = panX - (cx * (next - scale) / scale);
    panY = panY - (cy * (next - scale) / scale);
    scale = next;
    applyZoomPan();
    app.draw();
  }

  function updateDragFeedback() {
    const PHASE_IDLE = 'idle';
    const phase = interaction.phase;
    if (phase === PHASE_IDLE) {
      ghostEl.style.display = 'none';
      dropEl.style.display = 'none';
      interaction.releasePointerCapture();
      return;
    }
    const p = interaction.pointer;
    const go = interaction.ghostOffset;
    ghostEl.style.display = 'block';
    ghostEl.style.left = (p.x - go.x) + 'px';
    ghostEl.style.top = (p.y - go.y) + 'px';
    const dt = interaction.dropTarget;
    const circuit = app.currentCircuit;
    const validCell = dt
      && Number.isInteger(dt.column) && dt.column >= 0
      && Number.isInteger(dt.row) && dt.row >= 0
      && circuit && dt.row < circuit.numQubits;
    if (validCell) {
      const rect = canvas.getBoundingClientRect();
      const appRect = appEl.getBoundingClientRect();
      const lx = 80 + dt.column * 80 - appRect.left;
      const ty = 20 + dt.row * 48 - appRect.top;
      dropEl.style.display = 'block';
      dropEl.style.left = lx + 'px';
      dropEl.style.top = ty + 'px';
      dropEl.style.width = DROP_SIZE.w + 'px';
      dropEl.style.height = DROP_SIZE.h + 'px';
      dropEl.style.borderColor = dt.conflict ? 'var(--simqc-danger)' : 'var(--simqc-success)';
      dropEl.style.background = dt.conflict ? 'rgba(244, 135, 113, 0.2)' : 'rgba(137, 209, 133, 0.2)';
    } else {
      dropEl.style.display = 'none';
    }
  }

  canvas.addEventListener('pointerdown', (ev) => {
    interaction.capturePointer();
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (interaction.phase !== 'idle') {
      interaction.drag(ev.offsetX, ev.offsetY);
      interaction.snap(ev.offsetX, ev.offsetY, { colPitch: 80, rowPitch: 48, colOffset: 80, rowOffset: 20 });
      interaction.setDropTargetConflict(false);
    }
    updateDragFeedback();
  });

  canvas.addEventListener('pointerup', () => {
    interaction.releasePointerCapture();
    updateDragFeedback();
  });

  canvas.addEventListener('pointercancel', () => {
    interaction.releasePointerCapture();
    interaction.cancel();
    updateDragFeedback();
  });

  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const delta = ev.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
    zoomAt(delta, ev.clientX, ev.clientY);
  }, { passive: false });

  window.addEventListener('keydown', (ev) => {
    if (ev.key === '=' || ev.key === '+') { ev.preventDefault(); zoomAt(ZOOM_STEP, 0, 0); }
    else if (ev.key === '-') { ev.preventDefault(); zoomAt(-ZOOM_STEP, 0, 0); }
    else if (ev.key === '0') { ev.preventDefault(); scale = 1; panX = 0; panY = 0; applyZoomPan(); app.draw(); }
  });

  return { updateDragFeedback, applyZoomPan, zoomAt, getScale: () => scale, getPan: () => ({ x: panX, y: panY }) };
}

export { initCanvasInteraction as browserUiCanvas };