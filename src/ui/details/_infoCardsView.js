// =============================================================================
// src/ui/details/_infoCardsView.js
// -----------------------------------------------------------------------------
// Thin DOM renderers for the column, row and summary Details cards. All text
// comes from the pure card models; the Bloch sphere is painted on a canvas.
// =============================================================================

import { el, add, section, termLine } from './_detailsDom.js';
import { percent } from './_columnCard.js';
import { paintBlochSphere } from './_blochSpherePainter.js';
import { animateBloch } from '../panel/_blochAnimator.js';
import { motionFrame, motionDuration } from '../panel/blochMotion.js';
import { purityFromLength } from './purityWords.js';

const SPHERE_SIZE = 220;

export function renderColumnCard(root, model, { doc }) {
  add(root, el(doc, 'div', 'details-title', model.title));
  const gates = section(doc, 'Gates in this column');
  if (model.gates.length === 0) add(gates, el(doc, 'div', 'small details-none', 'Empty column.'));
  const list = el(doc, 'ul', 'details-list');
  for (const g of model.gates) add(list, el(doc, 'li', '', g));
  add(root, add(gates, list));
  if (model.range) add(root, el(doc, 'div', 'small', model.range));
  if (!model.hasState) return;
  const diff = section(doc, 'State before → after');
  if (model.unchanged) add(diff, el(doc, 'div', 'small details-none', 'This column leaves every amplitude unchanged.'));
  else {
    // Stacked per basis state: "|01⟩  0 → 1/√2∠π/2  (+50%)" wraps instead of overflowing a 260px panel.
    const table = el(doc, 'ul', 'details-diff');
    for (const c of model.changes) {
      const line = el(doc, 'li', 'details-diff-row');
      add(line, el(doc, 'span', 'details-mono details-diff-state', c.label),
        el(doc, 'span', 'details-mono details-diff-amp', `${c.before} \u2192 ${c.after}`),
        el(doc, 'span', 'details-mono details-diff-delta', `(${c.delta})`));
      line.title = `Chance ${c.probBefore} \u2192 ${c.probAfter}`;
      add(table, line);
    }
    add(diff, table);
  }
  add(root, diff);
}

// Returns a cancel function for the arrow glide when `motion` is given and the sphere is shown.
export function renderRowCard(root, model, { doc, motion = null, raf, now }) {
  add(root, el(doc, 'div', 'details-title', model.title));
  if (!model.available) {
    add(root, el(doc, 'div', 'small details-none', 'Qubit readouts are not available (no inspector, or not computed above 12 qubits \u2014 click the readout column beside a row on the canvas to compute).'));
    return null;
  }
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  const canvas = el(doc, 'canvas', 'details-bloch');
  canvas.width = SPHERE_SIZE * dpr;
  canvas.height = SPHERE_SIZE * dpr;
  canvas.style.width = `${SPHERE_SIZE}px`;
  canvas.style.height = `${SPHERE_SIZE}px`;
  canvas.setAttribute('aria-label', `Bloch sphere for ${model.title}`);
  canvas.title = 'Bloch sphere: the arrow points up for |0⟩ and down for |1⟩; a short arrow means this row is entangled with others or mixed. The faded line is its path over recent steps';
  const ctx = canvas.getContext('2d');
  const paint = (vector, trail) => {
    if (!ctx) return;
    if (ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintBlochSphere(ctx, { size: SPHERE_SIZE, vector, entropy: model.entropy, trail });
  };
  let cancel = null;
  if (motion) {
    const first = motionFrame(motion, 0);
    paint(first.tip, first.trail);
    cancel = animateBloch({
      duration: motionDuration(motion), raf, now,
      onFrame: (u) => {
        if (canvas.isConnected === false) { if (cancel) cancel(); return; }
        if (u >= 1) { paint(model.bloch, model.trail ?? []); return; }
        const f = motionFrame(motion, u);
        paint(f.tip, f.trail);
      },
    });
  } else paint(model.bloch, model.trail ?? []);
  const odds = section(doc, 'Measurement odds', 'probability');
  add(odds, el(doc, 'div', 'details-mono', `P(0) = ${percent(model.p0)}    P(1) = ${percent(model.p1)}`),
    el(doc, 'div', 'small', `This qubit is ${model.purity}.`));
  const purity = section(doc, 'Bloch vector', 'bloch-vector');
  const { x, y, z } = model.bloch;
  add(purity, el(doc, 'div', 'details-mono', `(x, y, z) = (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`),
    termLine(doc, 'bloch-length', 'Bloch length |r|', model.length.toFixed(3)),
    termLine(doc, 'purity', 'purity \u03b3', purityFromLength(model.length).toFixed(3)),
    termLine(doc, 'linear-entropy', 'S_L', model.entropy.toFixed(3)));
  add(root, canvas, odds, purity);
  return cancel;
}

export function renderSummaryCard(root, model, { doc }) {
  add(root, el(doc, 'div', 'details-title', 'Circuit summary'));
  if (model.note) add(root, el(doc, 'div', 'small', `${model.note}. Select one gate, row or column for details.`));
  else add(root, el(doc, 'div', 'small', 'Select a gate, a row or a column to see details here.'));
  if (model.lesson) {
    const look = section(doc, 'What to look for');
    add(look, el(doc, 'div', 'details-text', model.lesson));
    add(root, look);
  }
  const size = section(doc, 'Size');
  add(size, el(doc, 'div', '', `${model.qubits} qubit${model.qubits === 1 ? '' : 's'}, ${model.columns} column${model.columns === 1 ? '' : 's'}, ${model.totalGates} gate${model.totalGates === 1 ? '' : 's'}`));
  if (model.counts.length) add(size, el(doc, 'div', 'small', model.counts.map((c) => `${c.name} ×${c.count}`).join(', ')));
  add(root, size);
  const step = section(doc, 'Current step', 'column');
  add(step, el(doc, 'div', '', model.stepLabel ?? `Step ${model.step} of ${model.total}`));
  add(root, step);
  if (model.outcomes) {
    const top = section(doc, 'Most likely outcomes', 'probability');
    if (model.outcomes.length === 0) add(top, el(doc, 'div', 'small details-none', 'No state yet.'));
    for (const o of model.outcomes) add(top, el(doc, 'div', 'details-mono', `${o.label}  ${percent(o.prob)}`));
    add(root, top);
  }
}

