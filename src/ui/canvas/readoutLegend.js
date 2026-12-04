// Plain-language hover legend for the row-end readouts. Pure text; no DOM.

const pct = (v) => `${(v * 100).toFixed(1)}%`;

export function readoutLegend(row, readouts) {
  const p1 = readouts.p1[row];
  const sl = readouts.entropy[row];
  const [x, y, z] = [readouts.bloch[3 * row], readouts.bloch[3 * row + 1], readouts.bloch[3 * row + 2]];
  const link = sl > 1e-6 ? `Entangled with other qubits (S_L = ${sl.toFixed(3)}; 0.5 is the maximum).` : 'Not entangled (S_L = 0).';
  return {
    title: `Row q${row} readouts`,
    description: [
      `P(1) ${pct(p1)}: the chance a measurement of this qubit gives 1.`,
      `Bloch disc (x ${x.toFixed(2)}, y ${y.toFixed(2)}, z ${z.toFixed(2)}): the qubit's direction seen from the front; up is |0⟩, down is |1⟩, a short arrow means it is mixed.`,
      `Chain badge: ${link} Brighter and larger means more entangled.`,
    ].join(' '),
    theta: null,
  };
}
