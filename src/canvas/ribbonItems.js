// =============================================================================
// src/canvas/ribbonItems.js
// -----------------------------------------------------------------------------
// State ribbon: a strip under the grid with one mini cell per column showing the
// state AFTER that column. 'probabilities' stacks one P(1) bar per qubit row;
// 'bloch' draws one mini x-z disc per qubit. Pure; `cells[c]` is the per-step
// readouts ({p1, bloch}) for column c, or null. No DOM.
// =============================================================================

const BAR_H = 3;
const BAR_PITCH = 4;
const DISC_PITCH = 16;
const DISC_R = 6;
const PAD = 6;

export const ribbonModes = Object.freeze(['off', 'probabilities', 'bloch']);

// World-pixel height of the strip (0 when hidden), including the gap above it.
export function ribbonHeight(mode, rows, cw) {
  if (mode === 'probabilities') return PAD + rows * BAR_PITCH;
  if (mode === 'bloch') return PAD + Math.ceil(rows / discsPerCell(cw)) * DISC_PITCH;
  return 0;
}

const discsPerCell = (cw) => Math.max(1, Math.floor(cw / DISC_PITCH));

export function ribbonItems({ mode, cells, rows, lg, cw, cg, top, txfX, txfY, txfW, theme }) {
  const items = [];
  if (!cells || ribbonHeight(mode, rows, cw) === 0) return items;
  const perRow = discsPerCell(cw);
  cells.forEach((readouts, c) => {
    if (!readouts) return;
    const x0 = lg + c * (cw + cg);
    for (let q = 0; q < rows; q++) {
      if (mode === 'probabilities') {
        const p1 = Math.min(1, Math.max(0, readouts.p1[q]));
        items.push({ kind: 'ribbonBar', column: c, row: q, x: txfX(x0), y: txfY(top + PAD + q * BAR_PITCH), w: txfW(cw), h: txfW(BAR_H), frac: p1, fill: theme.accent, track: theme.border });
      } else {
        const cx = x0 + DISC_PITCH / 2 + (q % perRow) * DISC_PITCH;
        const cy = top + PAD + DISC_PITCH / 2 + Math.floor(q / perRow) * DISC_PITCH;
        const r = txfW(DISC_R);
        items.push({
          kind: 'ribbonBloch', column: c, row: q, cx: txfX(cx), cy: txfY(cy), r,
          tipX: txfX(cx) + readouts.bloch[3 * q] * r, tipY: txfY(cy) - readouts.bloch[3 * q + 2] * r,
          ring: theme.borderStrong, color: theme.accent,
        });
      }
    }
  });
  return items;
}
