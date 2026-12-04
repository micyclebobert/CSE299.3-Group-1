// =============================================================================
// src/ui/analysis/Condition.js
// -----------------------------------------------------------------------------
// Structured stop conditions, evaluated on raw state buffers (re[], im[]).
//   basisProb   { basis, op, value }  P(|basis>) op value
//   qubitP1     { row, op, value }    P(row = 1) op value
//   entanglement{ row, op, value, scale } linear entropy S_L = (1 - |r|^2) / 2 of the row's
//                                     reduced state, in [0, 0.5] (0.5 = maximally entangled).
//                                     scale: 'sl' marks the current scale. Conditions saved by
//                                     older versions have no scale and used 1 - |r|^2 in [0, 1];
//                                     parse() halves their value (documented migration).
//   step        { step }              true when the current step equals step
// Row q is bit q of the basis index; labels are big-endian kets (|q2 q1 q0>).
// =============================================================================

import { rowLinearEntropy } from './_rowEntropy.js';

const SL_SCALE = 'sl';
const KINDS = ['basisProb', 'qubitP1', 'entanglement', 'step'];
const compare = (a, op, b) => (op === '>' ? a > b : a < b);

export const Condition = Object.freeze({
  kinds: KINDS,

  basisProb(basis, op, value) { return { kind: 'basisProb', basis, op, value }; },
  qubitP1(row, op, value) { return { kind: 'qubitP1', row, op, value }; },
  entanglement(row, op, value) { return { kind: 'entanglement', row, op, value, scale: SL_SCALE }; },
  step(step) { return { kind: 'step', step }; },

  label(c, numQubits) {
    const n = Math.max(1, numQubits);
    const v = (x) => Number(x).toFixed(2);
    switch (c.kind) {
      case 'basisProb': return `P(|${c.basis.toString(2).padStart(n, '0')}⟩) ${c.op} ${v(c.value)}`;
      case 'qubitP1': return `P(q${c.row} = 1) ${c.op} ${v(c.value)}`;
      case 'entanglement': return `S_L(q${c.row}) ${c.op} ${Number(c.value).toFixed(3)}`;
      case 'step': return `Step = ${c.step}`;
      default: return 'Unknown condition';
    }
  },

  evaluate(c, re, im, numQubits, step = 0) {
    const dim = 1 << numQubits;
    switch (c.kind) {
      case 'step': return step === c.step;
      case 'basisProb': {
        if (c.basis < 0 || c.basis >= dim) return false;
        return compare(re[c.basis] * re[c.basis] + im[c.basis] * im[c.basis], c.op, c.value);
      }
      case 'qubitP1': {
        const mask = 1 << c.row;
        let p1 = 0;
        for (let i = 0; i < dim; i++) if (i & mask) p1 += re[i] * re[i] + im[i] * im[i];
        return compare(p1, c.op, c.value);
      }
      case 'entanglement': return compare(rowLinearEntropy(re, im, numQubits, c.row), c.op, c.value);
      default: return false;
    }
  },

  // Plain-object round trip for localStorage. parse() returns null for invalid input.
  serialize(c) { return { ...c }; },

  parse(raw, numQubits = Infinity) {
    if (!raw || typeof raw !== 'object' || !KINDS.includes(raw.kind)) return null;
    const int = (x) => Number.isInteger(x) && x >= 0;
    if (raw.kind === 'step') return int(raw.step) ? { kind: 'step', step: raw.step } : null;
    if (raw.op !== '>' && raw.op !== '<') return null;
    if (typeof raw.value !== 'number' || !Number.isFinite(raw.value)) return null;
    if (raw.kind === 'basisProb') return int(raw.basis) && raw.basis < 2 ** Math.min(numQubits, 52) ? { kind: 'basisProb', basis: raw.basis, op: raw.op, value: raw.value } : null;
    if (!int(raw.row) || raw.row >= numQubits) return null;
    if (raw.kind === 'entanglement') {
      const value = raw.scale === SL_SCALE ? raw.value : raw.value / 2; // legacy 1 - |r|^2 scale -> S_L
      return { kind: 'entanglement', row: raw.row, op: raw.op, value, scale: SL_SCALE };
    }
    return { kind: raw.kind, row: raw.row, op: raw.op, value: raw.value };
  },
});
