// =============================================================================
// src/ui/panel/blochGridView.js
// -----------------------------------------------------------------------------
// Bloch tab: a responsive grid with one sphere for every qubit row. Dragging on
// any sphere rotates the shared view (angles live in this closure, i.e. UI
// state). Captions show |r|, purity and S_L (see details/purityWords.js).
// =============================================================================

import { paintBlochGrid } from './blochGridPainter.js';
import { purityCaption, PURITY_DEFINITIONS } from '../details/purityWords.js';
import { DEFAULT_VIEW, dragView } from './blochProjection.js';

const SIZE = 168;
export const BLOCH_LEGEND = "Arrow = qubit's own state. On the surface: not entangled. Shorter arrow / dot at centre: entangled with other qubits.";

export function blochGridView(app, defaultEl, { doc = typeof document === 'undefined' ? null : document } = {}) {
  let view = { ...DEFAULT_VIEW };
  let cells = [];
  let gridEl = null;
  let legendEl = null;
  let hostEl = null;
  let drag = null;

  const el = (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function paintCell(cell, q) {
    const v = app.bloch(q);
    const r = Math.hypot(v.x, v.y, v.z);
    const ctx = cell.canvas.getContext('2d');
    if (ctx) {
      const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
      if (ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintBlochGrid(ctx, { size: SIZE, vector: v, entropy: app.linearEntropy(q), view });
    }
    cell.caption.textContent = purityCaption(q, r);
    cell.caption.title = `${PURITY_DEFINITIONS.length} ${PURITY_DEFINITIONS.purity} ${PURITY_DEFINITIONS.entropy}`;
  }

  function repaint() {
    cells.forEach((cell, q) => paintCell(cell, q));
  }

  function bindDrag(canvas) {
    canvas.addEventListener('pointerdown', (ev) => {
      drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
      if (typeof canvas.setPointerCapture === 'function') canvas.setPointerCapture(ev.pointerId);
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (!drag || ev.pointerId !== drag.id) return;
      view = dragView(view, ev.clientX - drag.x, ev.clientY - drag.y);
      drag.x = ev.clientX;
      drag.y = ev.clientY;
      repaint();
    });
    const end = (ev) => { if (drag && ev.pointerId === drag.id) drag = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  function build(n) {
    gridEl.textContent = '';
    cells = [];
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    for (let q = 0; q < n; q += 1) {
      const cellEl = el('div', 'bloch-cell');
      const canvas = el('canvas', 'bloch-canvas');
      canvas.width = SIZE * dpr;
      canvas.height = SIZE * dpr;
      canvas.style.width = `${SIZE}px`;
      canvas.style.height = `${SIZE}px`;
      canvas.setAttribute('aria-label', `Bloch sphere for q${q}; drag to rotate`);
      bindDrag(canvas);
      const caption = el('div', 'bloch-caption');
      cellEl.appendChild(canvas);
      cellEl.appendChild(caption);
      gridEl.appendChild(cellEl);
      cells.push({ canvas, caption });
    }
  }

  function renderBloch(targetEl = defaultEl) {
    const n = app.numQubits;
    if (hostEl !== targetEl) {
      hostEl = targetEl;
      hostEl.textContent = '';
      legendEl = el('p', 'bloch-legend muted', BLOCH_LEGEND);
      gridEl = el('div', 'bloch-grid');
      hostEl.appendChild(legendEl);
      hostEl.appendChild(gridEl);
      cells = [];
    }
    if (typeof app.heavyReadoutsEnabled === 'function' && !app.heavyReadoutsEnabled()) {
      gridEl.textContent = '';
      cells = [];
      legendEl.hidden = true;
      const note = el('div', 'state-note', `Bloch spheres are off for ${n} qubits (slow). `);
      const btn = el('button', '', 'Compute now');
      btn.type = 'button';
      btn.addEventListener('click', () => app.enableHeavyReadouts());
      note.appendChild(btn);
      gridEl.appendChild(note);
      return;
    }
    legendEl.hidden = false;
    if (cells.length !== n) build(n);
    repaint();
  }

  return { renderBloch, getView: () => ({ ...view }) };
}
