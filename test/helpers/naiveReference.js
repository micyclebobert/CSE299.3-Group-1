// Naive O(4^n) full-matrix reference simulator for differential tests.
// Built only on src/core/Matrix.js and Complex.js; never touches src/sim.
// Row q is bit q of the basis index (little-endian); the Kronecker product is
// therefore ordered row n-1 (leftmost) ... row 0 (rightmost).
import { Complex } from '../../src/core/Complex.js';
import { Matrix } from '../../src/core/Matrix.js';

export const PROFILES = [
  'purely-real',
  'purely-imaginary',
  'fully-complex',
  'complex-real',
  'complex-imaginary',
  'imaginary-real',
];

const R2 = Math.SQRT1_2;

function m2(a, b, c, d) {
  return new Matrix([
    [new Complex(a[0], a[1]), new Complex(b[0], b[1])],
    [new Complex(c[0], c[1]), new Complex(d[0], d[1])],
  ]);
}

export function referenceGate2x2(gateId, theta) {
  const c = Math.cos(theta / 2);
  const s = Math.sin(theta / 2);
  switch (gateId) {
    case 'I': return m2([1, 0], [0, 0], [0, 0], [1, 0]);
    case 'X': return m2([0, 0], [1, 0], [1, 0], [0, 0]);
    case 'Y': return m2([0, 0], [0, -1], [0, 1], [0, 0]);
    case 'Z': return m2([1, 0], [0, 0], [0, 0], [-1, 0]);
    case 'H': return m2([R2, 0], [R2, 0], [R2, 0], [-R2, 0]);
    case 'S': return m2([1, 0], [0, 0], [0, 0], [0, 1]);
    case 'T': return m2([1, 0], [0, 0], [0, 0], [R2, R2]);
    case 'Rx': return m2([c, 0], [0, -s], [0, -s], [c, 0]);
    case 'Ry': return m2([c, 0], [-s, 0], [s, 0], [c, 0]);
    case 'Rz': return m2([c, -s], [0, 0], [0, 0], [c, s]);
    default: throw new Error(`naiveReference: unknown gate ${gateId}`);
  }
}

const P0 = m2([1, 0], [0, 0], [0, 0], [0, 0]);
const P1 = m2([0, 0], [0, 0], [0, 0], [1, 0]);

function kronRows(factorAt, n) {
  let acc = factorAt(n - 1);
  for (let q = n - 2; q >= 0; q--) {
    acc = Matrix.tensorProduct(acc, factorAt(q));
  }
  return acc;
}

function controlledUnitary(u2, target, controls, n) {
  const id = Matrix.identity(2);
  const factors = (withU) => (q) => {
    if (q === target) return withU ? u2 : id;
    const ctl = controls.find((c) => c.row === q);
    if (ctl === undefined) return id;
    return ctl.on ? P1 : P0;
  };
  const applied = kronRows(factors(true), n);
  const gate = kronRows(factors(false), n);
  return Matrix.add(applied, Matrix.sub(Matrix.identity(1 << n), gate));
}

function swapUnitary(q0, q1, n) {
  const size = 1 << n;
  const m = Matrix.zeros(size, size);
  const a = 1 << q0;
  const b = 1 << q1;
  for (let i = 0; i < size; i++) {
    const swapped = ((i & a) !== 0) !== ((i & b) !== 0) ? i ^ a ^ b : i;
    m.data[swapped][i] = new Complex(1, 0);
  }
  return m;
}

export function buildUnitary(instr, n) {
  const controls = instr.controls || [];
  switch (instr.gateId) {
    case 'SWAP': return swapUnitary(instr.target, instr.target2, n);
    case 'CNOT':
    case 'Toffoli':
      return controlledUnitary(referenceGate2x2('X'), instr.target, controls, n);
    case 'CZ':
      return controlledUnitary(referenceGate2x2('Z'), instr.target, controls, n);
    default:
      return controlledUnitary(
        referenceGate2x2(instr.gateId, instr.thetaRad), instr.target, controls, n,
      );
  }
}

export function applyMatrix(re, im, matrix) {
  const size = re.length;
  const outRe = new Float64Array(size);
  const outIm = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const row = matrix.data[i];
    let ar = 0;
    let ai = 0;
    for (let j = 0; j < size; j++) {
      ar += row[j].real * re[j] - row[j].imaginary * im[j];
      ai += row[j].real * im[j] + row[j].imaginary * re[j];
    }
    outRe[i] = ar;
    outIm[i] = ai;
  }
  return { re: outRe, im: outIm };
}

export function applyReference(re, im, instr, n) {
  return applyMatrix(re, im, buildUnitary(instr, n));
}

export function simulateReference(instrs, n, re0, im0) {
  let state = { re: Float64Array.from(re0), im: Float64Array.from(im0) };
  for (let k = 0; k < instrs.length; k++) {
    state = applyReference(state.re, state.im, instrs[k], n);
  }
  return state;
}

// Random normalized full-register state following one of the six profiles
// (CONVENTIONS section 12). Mixed profiles alternate the two kinds by index parity.
export function randomState(rng, n, profile) {
  const size = 1 << n;
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const kinds = {
    'purely-real': ['r', 'r'],
    'purely-imaginary': ['i', 'i'],
    'fully-complex': ['c', 'c'],
    'complex-real': ['c', 'r'],
    'complex-imaginary': ['c', 'i'],
    'imaginary-real': ['i', 'r'],
  }[profile];
  if (kinds === undefined) throw new Error(`unknown profile ${profile}`);
  let norm = 0;
  for (let k = 0; k < size; k++) {
    const kind = kinds[k & 1];
    const a = rng() * 2 - 1;
    const b = rng() * 2 - 1;
    re[k] = kind === 'i' ? 0 : a;
    im[k] = kind === 'r' ? 0 : b;
    norm += re[k] * re[k] + im[k] * im[k];
  }
  const inv = 1 / Math.sqrt(norm > 0 ? norm : 1);
  for (let k = 0; k < size; k++) {
    re[k] *= inv;
    im[k] *= inv;
  }
  if (norm === 0) re[0] = 1;
  return { re, im };
}
