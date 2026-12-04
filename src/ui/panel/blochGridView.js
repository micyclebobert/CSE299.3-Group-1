// =============================================================================
// src/ui/panel/blochGridView.js
// -----------------------------------------------------------------------------
// Bloch tab: a responsive grid with one sphere for every qubit row. Dragging on
// any sphere rotates the shared view (angles live in this closure, i.e. UI
// state). Captions show |r|, purity and S_L (see details/purityWords.js).
// =============================================================================

import { paintBlochGrid } from './_blochGridPainter.js';
import { purityCaption, PURITY_DEFINITIONS } from '../details/purityWords.js';
import { DEFAULT_VIEW, dragView } from './_blochProjection.js';
import { animateBloch, prefersReducedMotion } from './_blochAnimator.js';
import { blochMotion, motionFrame, motionDuration } from './blochMotion.js';
import { blochCellSize, BLOCH_SIZE_DEFAULT } from './blochCellSize.js';

const HOST_PADDING = 12;
const LEGEND_MARGIN = 8;
const BLOCH_LEGEND = "Arrow = qubit's own state. On the surface: not entangled. Shorter arrow / dot at centre: entangled with other qubits. Faded line = its path over recent steps.";

export function blochGridView(app, defaultEl, { doc = typeof document === 'undefined' ? null : document, raf, now, reducedMotion } = {}) {
  let view = { ...DEFAULT_VIEW };
  let cells = [];
  let gridEl = null;
  let legendEl = null;
  let hostEl = null;
  let drag = null;
  let size = BLOCH_SIZE_DEFAULT;
  let last = null;
  let cancelAnim = null;
  let motions = null;
  let progress = 0;

  const el = (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function stopAnim() {
    if (cancelAnim) cancelAnim();
    cancelAnim = null;
    motions = null;
  }

  function paintCell(cell, q) {
    const frame = motions && motions[q] ? motionFrame(motions[q], progress) : null;
    const v = app.bloch(q);
    const r = Math.hypot(v.x, v.y, v.z);
    const ctx = cell.canvas.getContext('2d');
    if (ctx) {
      const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
      if (ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintBlochGrid(ctx, {
        size, vector: frame ? frame.tip : v, entropy: app.linearEntropy(q), view,
        trail: frame ? frame.trail : (typeof app.blochTrail === 'function' ? app.blochTrail(q) : []),
      });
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

  // Glide the arrows of every row that moved between the last painted step and this one.
  function startAnim(fromStep, toStep) {
    const found = cells.map((_, q) => blochMotion({ fromStep, toStep, trailAt: (s) => app.blochTrail(q, s) }));
    const moving = found.filter(Boolean);
    if (moving.length === 0) return;
    motions = found;
    progress = 0;
    const duration = Math.max(...moving.map(motionDuration));
    cancelAnim = animateBloch({
      duration, raf, now,
      onFrame: (u) => { progress = u; repaint(); },
      onDone: () => { stopAnim(); repaint(); },
    });
  }

  function build(n) {
    stopAnim();
    gridEl.textContent = '';
    cells = [];
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    for (let q = 0; q < n; q += 1) {
      const cellEl = el('div', 'bloch-cell');
      const canvas = el('canvas', 'bloch-canvas');
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      canvas.setAttribute('aria-label', `Bloch sphere for q${q}; drag to rotate`);
      canvas.title = `Row q${q} on its own: the arrow is its reduced Bloch vector, and a short arrow means it is entangled with other rows. The faded line shows its path over recent steps. Drag to rotate all spheres together`;
      bindDrag(canvas);
      const caption = el('div', 'bloch-caption');
      cellEl.appendChild(canvas);
      cellEl.appendChild(caption);
      gridEl.appendChild(cellEl);
      cells.push({ canvas, caption });
    }
  }

  // Room for the sphere rows: from the host's top edge to the bottom of its panel (the host itself is
  // only as tall as its content). 0 when unmeasurable (tests, hidden tab) = keep the default size.
  function roomBelow(host) {
    const panel = typeof host.closest === 'function' ? host.closest('.panel') : null;
    if (!panel || typeof panel.getBoundingClientRect !== 'function') return host.clientHeight || 0;
    const room = panel.getBoundingClientRect().bottom - host.getBoundingClientRect().top - HOST_PADDING;
    return host.clientHeight > 0 && room > 0 ? room : 0;
  }

  // The sphere size follows the panel height: re-render when the panel is resized or the tab is first shown.
  function watchHeight(host) {
    const panel = typeof host.closest === 'function' ? host.closest('.panel') : null;
    if (typeof ResizeObserver === 'undefined' || !panel) return;
    let last = roomBelow(host);
    new ResizeObserver(() => {
      const room = roomBelow(host);
      if (room > 0 && Math.abs(room - last) >= 1 && hostEl === host) { last = room; renderBloch(host); }
    }).observe(panel);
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
      watchHeight(hostEl);
    }
    if (typeof app.heavyReadoutsEnabled === 'function' && !app.heavyReadoutsEnabled()) {
      stopAnim();
      last = null;
      gridEl.textContent = '';
      cells = [];
      legendEl.hidden = true;
      const note = el('div', 'state-note', `Bloch spheres are off for ${n} qubits (slow). `);
      const btn = el('button', '', 'Compute now');
      btn.type = 'button';
      btn.title = 'Compute the Bloch spheres now; this can be slow for many rows';
      btn.addEventListener('click', () => app.enableHeavyReadouts());
      note.appendChild(btn);
      gridEl.appendChild(note);
      return;
    }
    legendEl.hidden = false;
    const fitted = blochCellSize(roomBelow(hostEl), (legendEl.offsetHeight || 0) + LEGEND_MARGIN);
    if (cells.length !== n || fitted !== size) {
      size = fitted;
      gridEl.style.gridTemplateColumns = `repeat(auto-fill, minmax(${size + 8}px, 1fr))`;
      build(n);
    }
    const circuit = app.currentCircuit;
    const step = typeof app.getCurrentStep === 'function' ? app.getCurrentStep() : 0;
    const reduced = typeof reducedMotion === 'boolean' ? reducedMotion : prefersReducedMotion();
    const animate = last && last.circuit === circuit && last.step !== step && typeof app.blochTrail === 'function' && !reduced;
    const fromStep = last ? last.step : step;
    const fromSame = (c, st) => Boolean(last) && last.circuit === c && last.step === st;
    const unchanged = fromSame(circuit, step);
    last = { circuit, step };
    if (!unchanged) stopAnim();
    repaint();
    if (animate) startAnim(fromStep, step);
  }

  return { renderBloch, getView: () => ({ ...view }) };
}
