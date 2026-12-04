// Plain-language hover legend for the row-end readouts. Pure text; no DOM.

import { entanglementClass, purityFromLength, PURITY_DEFINITIONS, NOT_COMPUTED_TIP } from '../details/purityWords.js';

const pct = (v) => `${(v * 100).toFixed(1)}%`;

// Legend for rows whose readouts are deferred (large circuits): explains the dash and how to compute.
export function deferredReadoutLegend(row) {
  return { title: `q${row} readouts`, description: `Readouts are ${NOT_COMPUTED_TIP}.`, theta: null };
}

export function readoutLegend(row, readouts) {
  const p1 = readouts.p1[row];
  const sl = readouts.entropy[row];
  const [x, y, z] = [readouts.bloch[3 * row], readouts.bloch[3 * row + 1], readouts.bloch[3 * row + 2]];
  const kind = entanglementClass(sl);
  const r = Math.hypot(x, y, z);
  const link = kind === 'pure' ? 'Not entangled (S_L = 0).'
    : `${kind === 'maximal' ? 'Maximally' : 'Partly'} entangled with other qubits (S_L = ${sl.toFixed(3)}; 0.5 is the maximum).`;
  return {
    title: `q${row} readouts`,
    description: [
      `P(1) ${pct(p1)}: the chance a measurement of this qubit gives 1.`,
      `Bloch disc (x ${x.toFixed(2)}, y ${y.toFixed(2)}, z ${z.toFixed(2)}): the qubit's direction seen from the front; up is |0⟩, down is |1⟩, right is +x; a cross beside the disc means +y points into the screen and a dot means -y, a short arrow means it is mixed (|r| ${r.toFixed(2)}, purity \u03b3 ${purityFromLength(r).toFixed(2)}). ${PURITY_DEFINITIONS.entropy}`,
      `Chain badge: ${link} Brighter and larger means more entangled.`,
    ].join(' '),
    theta: null,
  };
}
