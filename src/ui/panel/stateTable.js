// =============================================================================
// src/ui/panel/stateTable.js
// -----------------------------------------------------------------------------
// Pure model behind the State tab's single amplitude table: which basis states
// to list, filtering, sorting and the text for amplitude / phase cells. Kets are
// big-endian labels (|q(n-1)..q0>) built here; the core only knows indices.
// =============================================================================

import { ketLabel } from '../details/ketLabel.js';
import { formatComplex, formatPhase } from '../details/formatComplex.js';

export const ZERO_EPS = 1e-9;
export const ALL_LIMIT = 256; // up to 2^8 states are listed in full
export const TOP_LIMIT = 64;

// Phase of an amplitude as a hue in degrees [0, 360).
export function phaseHue(re, im) {
  const deg = (Math.atan2(im, re) * 180) / Math.PI;
  return (deg + 360) % 360;
}

// The query is matched against the ket's bit string: "10" finds |101> and |010>.
export function matchesKet(label, query) {
  const q = String(query ?? '').replace(/[^01]/g, '');
  if (q === '') return true;
  return label.replace(/[^01]/g, '').includes(q);
}

// Candidate basis states. Small registers list every state; larger ones the most probable ones.
export function collectEntries(app) {
  const n = app.numQubits;
  const size = 2 ** n;
  const toEntry = (index, a) => ({ index, label: ketLabel(index, n), re: a.re, im: a.im, prob: a.prob });
  if (size <= ALL_LIMIT && typeof app.amplitudes === 'function') {
    const amps = app.amplitudes();
    if (amps.length === size) return { entries: amps.map((a, i) => toEntry(i, a)), truncated: false, total: size };
  }
  const top = typeof app.topAmplitudes === 'function' ? app.topAmplitudes(TOP_LIMIT) : null;
  if (!top) return { entries: [], truncated: false, total: 0 };
  return { entries: top.entries.map((e) => toEntry(e.index, e)), truncated: top.total > top.entries.length, total: top.total };
}

export function stateRows(entries, { hideZero = true, sort = 'index', filter = '' } = {}) {
  const rows = entries.filter((e) => (!hideZero || e.prob > ZERO_EPS) && matchesKet(e.label, filter));
  if (sort === 'prob') rows.sort((a, b) => b.prob - a.prob || a.index - b.index);
  else rows.sort((a, b) => a.index - b.index);
  return rows;
}

export function amplitudeText(e, exact) {
  if (exact) return formatComplex(e);
  return `${e.re.toFixed(4)} ${e.im < 0 ? '-' : '+'} ${Math.abs(e.im).toFixed(4)}i`;
}

export function phaseText(e, exact) {
  if (e.prob <= ZERO_EPS) return '—';
  const rad = Math.atan2(e.im, e.re);
  return exact ? formatPhase(rad) : `${rad.toFixed(3)} rad`;
}

export function probabilityText(p) {
  return `${(p * 100).toFixed(2)}%`;
}

export const stateTable = Object.freeze({
  ZERO_EPS,
  ALL_LIMIT,
  TOP_LIMIT,
  phaseHue,
  matchesKet,
  collectEntries,
  stateRows,
  amplitudeText,
  phaseText,
  probabilityText,
});
