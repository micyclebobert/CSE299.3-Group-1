// Row-end readout draw items: P(1) bar with percentage, mini Bloch disc and entanglement badge.
// Pure geometry; values come from a provider injected by _main.js (inspector/StepReadouts).

import { rowY } from '../editor/_Layout.js';

const BAR_W = 44;
const BAR_H = 8;
const PCT_GAP = 4;
const DISC_OFFSET = 94;
const DISC_R = 12;
const BADGE_OFFSET = 122;
const MAX_LINEAR_ENTROPY = 0.5; // keep in step with ui/details/purityWords.js (canvas/ may not import ui/)
const PURE_MAX_SL = 1e-6;

export function readoutItems({ readouts, rows, x0, rh, rg, txfX, txfY, txfW, theme }) {
  const items = [];
  if (!readouts) {
    // Deferred (not computed): one dash per row instead of misleading "zero" readouts.
    for (let q = 0; q < rows; q += 1) {
      items.push({ kind: 'readoutPending', row: q, x: txfX(x0), y: txfY(rowY(q, rh, rg) + rh / 2), text: '\u2013', color: theme.textMuted });
    }
    return items;
  }
  for (let q = 0; q < rows; q += 1) {
    const cy = txfY(rowY(q, rh, rg) + rh / 2);
    const p1 = clamp01(readouts.p1[q]);
    items.push({
      kind: 'readoutBar', row: q, x: txfX(x0), y: cy - txfW(BAR_H) / 2, w: txfW(BAR_W), h: txfW(BAR_H),
      frac: p1, fill: theme.accent, track: theme.border,
      text: `${Math.round(p1 * 100)}%`, textX: txfX(x0 + BAR_W + PCT_GAP), textY: cy, color: theme.textMuted,
    });
    const bx = readouts.bloch[3 * q];
    const by = readouts.bloch[3 * q + 1];
    const bz = readouts.bloch[3 * q + 2];
    const cx = txfX(x0 + DISC_OFFSET);
    const r = txfW(DISC_R);
    items.push({
      kind: 'readoutBloch', row: q, cx, cy, r,
      // x-z plane projection (z up); the y component (into the screen when +) is a marker beside the disc.
      tipX: cx + bx * r, tipY: cy - bz * r, y: by,
      ring: theme.borderStrong, color: theme.accent, yColor: theme.entropyAccent,
    });
    const sl = Math.max(readouts.entropy[q], 0);
    const level = Math.min(sl / MAX_LINEAR_ENTROPY, 1);
    items.push({
      kind: 'readoutBadge', row: q, cx: txfX(x0 + BADGE_OFFSET), cy, r: txfW(4 + 3 * level),
      alpha: sl >= PURE_MAX_SL ? 0.35 + 0.65 * level : 0.12, entropy: sl, color: theme.entropyAccent,
    });
  }
  return items;
}

function clamp01(v) { return v > 0 ? (v < 1 ? v : 1) : 0; }
