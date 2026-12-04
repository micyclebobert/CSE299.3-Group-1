// =============================================================================
// src/ui/details/columnCard.js
// -----------------------------------------------------------------------------
// Pure card model for one column: the gates in plain words and the before ->
// after state diff (top changed basis states). States are anything exposing
// size()/getRe()/getIm() (the shape AppController.getStateAtStep returns).
// =============================================================================

import { formatComplex } from './formatComplex.js';
import { ketLabel } from './ketLabel.js';
import { describeGate } from './gateWords.js';

const EPS = 1e-9;

export function percent(p) {
  const text = (p * 100).toFixed(1);
  return `${text.endsWith('.0') ? text.slice(0, -2) : text}%`;
}

// Signed probability change in percentage points, e.g. "+50%" / "-12.5%" (0 reads "±0%").
export function probabilityDelta(before, after) {
  const d = after - before;
  if (Math.abs(d) < 5e-4) return '\u00b10%';
  return `${d > 0 ? '+' : '\u2212'}${percent(Math.abs(d))}`;
}

// Basis states whose amplitude differs between `before` and `after`, largest change first.
export function stateDiff(before, after, { top = 6 } = {}) {
  if (!before || !after) return [];
  const n = after.numQubits();
  const rows = [];
  for (let i = 0; i < after.size(); i += 1) {
    const b = { re: before.getRe(i), im: before.getIm(i) };
    const a = { re: after.getRe(i), im: after.getIm(i) };
    const change = Math.hypot(a.re - b.re, a.im - b.im);
    if (change < EPS) continue;
    const pb = b.re * b.re + b.im * b.im;
    const pa = a.re * a.re + a.im * a.im;
    rows.push({ index: i, label: ketLabel(i, n), before: b, after: a, probBefore: pb, probAfter: pa, score: Math.max(change, Math.abs(pa - pb)) });
  }
  rows.sort((x, y) => y.score - x.score || x.index - y.index);
  return rows.slice(0, top).map(({ score, ...row }) => row);
}

// ctx: { column, columnObj, before, after, gateInfo, range } (range = controller step labels, "A -> B")
export function columnCardModel({ column, columnObj, before, after, gateInfo, range = '' }) {
  const gates = columnObj ? columnObj.gates.map((g) => describeGate(g, gateInfo)) : [];
  const hasState = Boolean(before && after);
  const changes = stateDiff(before, after).map((c) => ({
    label: c.label,
    before: formatComplex(c.before),
    after: formatComplex(c.after),
    probBefore: percent(c.probBefore),
    probAfter: percent(c.probAfter),
    delta: probabilityDelta(c.probBefore, c.probAfter),
  }));
  return { title: `Column ${column + 1}`, range, gates, hasState, changes, unchanged: hasState && changes.length === 0 };
}

export const columnCard = Object.freeze({
  percent,
  probabilityDelta,
  stateDiff,
  columnCardModel,
});
