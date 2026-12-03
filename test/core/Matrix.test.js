// =============================================================================
// test/core/Matrix.test.js
// -----------------------------------------------------------------------------
// Mirrors src/core/Matrix.js 1:1 per CONVENTIONS.md #224
// =============================================================================

import { test } from 'node:test';
import { strictEqual, ok, throws } from 'assert';
import { Complex } from '../../src/core/Complex.js';
import { Matrix } from '../../src/core/Matrix.js';

test('Matrix identity', () => {
  const I = Matrix.identity(2);
  strictEqual(I.rows, 2);
  strictEqual(I.cols, 2);
  strictEqual(I.data[0][0].real, 1);
  strictEqual(I.data[0][1].real, 0);
  strictEqual(I.data[1][0].real, 0);
  strictEqual(I.data[1][1].real, 1);
});

test('Matrix multiply by identity', () => {
  const A = new Matrix([
    [new Complex(1, 2), new Complex(3, 4)],
    [new Complex(5, 6), new Complex(7, 8)],
  ]);
  const I2 = Matrix.identity(2);
  const result = A.multiply(I2);
  strictEqual(result.data[0][0].real, 1);
  strictEqual(result.data[0][0].imaginary, 2);
  strictEqual(result.data[0][1].real, 3);
  strictEqual(result.data[0][1].imaginary, 4);
  strictEqual(result.data[1][0].real, 5);
  strictEqual(result.data[1][0].imaginary, 6);
  strictEqual(result.data[1][1].real, 7);
  strictEqual(result.data[1][1].imaginary, 8);
});

test('Matrix multiply by identity on the left', () => {
  const A = new Matrix([
    [new Complex(1, 2), new Complex(3, 4)],
    [new Complex(5, 6), new Complex(7, 8)],
  ]);
  const I2 = Matrix.identity(2);
  const result = I2.multiply(A);
  strictEqual(result.data[0][0].real, 1);
  strictEqual(result.data[0][0].imaginary, 2);
  strictEqual(result.data[0][1].real, 3);
  strictEqual(result.data[0][1].imaginary, 4);
  strictEqual(result.data[1][0].real, 5);
  strictEqual(result.data[1][0].imaginary, 6);
  strictEqual(result.data[1][1].real, 7);
  strictEqual(result.data[1][1].imaginary, 8);
});

test('Matrix conjugateTranspose', () => {
  const M = new Matrix([
    [new Complex(1, 2), new Complex(3, 4)],
    [new Complex(5, 6), new Complex(7, 8)],
  ]);
  const ct = M.conjugateTranspose();
  strictEqual(ct.data[0][0].real, 1);
  strictEqual(ct.data[0][0].imaginary, -2);
  strictEqual(ct.data[0][1].real, 5);
  strictEqual(ct.data[0][1].imaginary, -6);
  strictEqual(ct.data[1][0].real, 3);
  strictEqual(ct.data[1][0].imaginary, -4);
  strictEqual(ct.data[1][1].real, 7);
  strictEqual(ct.data[1][1].imaginary, -8);
});

test('Matrix isUnitary accepts identity', () => {
  ok(Matrix.isUnitary(Matrix.identity(2)));
});

test('Matrix isUnitary rejects non-unitary', () => {
  const M = new Matrix([
    [new Complex(2, 0), new Complex(0, 0)],
    [new Complex(0, 0), new Complex(2, 0)],
  ]);
  ok(!Matrix.isUnitary(M));
});

test('Matrix tensorProduct', () => {
  const I2 = Matrix.identity(2);
  const product = Matrix.tensorProduct(I2, I2);
  strictEqual(product.rows, 4);
  strictEqual(product.cols, 4);
  // I2 tensor I2 = I4: assert all 16 elements exactly
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const expected = i === j ? new Complex(1, 0) : new Complex(0, 0);
      strictEqual(product.data[i][j].real, expected.real);
      strictEqual(product.data[i][j].imaginary, expected.imaginary);
    }
  }
  // Non-trivial case: X tensor Z
  const X = new Matrix([
    [new Complex(0, 0), new Complex(1, 0)],
    [new Complex(1, 0), new Complex(0, 0)],
  ]);
  const Z = new Matrix([
    [new Complex(1, 0), new Complex(0, 0)],
    [new Complex(0, 0), new Complex(-1, 0)],
  ]);
  const xz = Matrix.tensorProduct(X, Z);
  strictEqual(xz.data[0][0].real, 0);
  strictEqual(xz.data[0][1].real, 0);
  strictEqual(xz.data[0][2].real, 1);
  strictEqual(xz.data[0][3].real, 0);
  strictEqual(xz.data[1][0].real, 0);
  strictEqual(xz.data[1][1].real, -0);
  strictEqual(xz.data[1][2].real, 0);
  strictEqual(xz.data[1][3].real, -1);
  strictEqual(xz.data[2][0].real, 1);
  strictEqual(xz.data[2][1].real, 0);
  strictEqual(xz.data[2][2].real, 0);
  strictEqual(xz.data[2][3].real, 0);
  strictEqual(xz.data[3][0].real, 0);
  strictEqual(xz.data[3][1].real, -1);
  strictEqual(xz.data[3][2].real, 0);
  strictEqual(xz.data[3][3].real, -0);
});

test('Matrix zeros', () => {
  const Z = Matrix.zeros(2, 3);
  strictEqual(Z.rows, 2);
  strictEqual(Z.cols, 3);
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 3; j++) {
      strictEqual(Z.data[i][j].real, 0);
      strictEqual(Z.data[i][j].imaginary, 0);
    }
  }
});

test('Matrix add', () => {
  const A = new Matrix([
    [new Complex(1, 2), new Complex(3, 4)],
    [new Complex(5, 6), new Complex(7, 8)],
  ]);
  const B = new Matrix([
    [new Complex(1, 0), new Complex(0, 1)],
    [new Complex(2, 0), new Complex(0, 2)],
  ]);
  const C = Matrix.add(A, B);
  strictEqual(C.data[0][0].real, 2);
  strictEqual(C.data[0][0].imaginary, 2);
  strictEqual(C.data[0][1].real, 3);
  strictEqual(C.data[0][1].imaginary, 5);
  strictEqual(C.data[1][0].real, 7);
  strictEqual(C.data[1][0].imaginary, 6);
  strictEqual(C.data[1][1].real, 7);
  strictEqual(C.data[1][1].imaginary, 10);
  const D = A.add(B);
  strictEqual(D.data[1][1].real, 7);
  strictEqual(D.data[1][1].imaginary, 10);
});

test('Matrix sub', () => {
  const A = new Matrix([
    [new Complex(1, 2), new Complex(3, 4)],
    [new Complex(5, 6), new Complex(7, 8)],
  ]);
  const B = new Matrix([
    [new Complex(1, 0), new Complex(0, 1)],
    [new Complex(2, 0), new Complex(0, 2)],
  ]);
  const C = Matrix.sub(A, B);
  strictEqual(C.data[0][0].real, 0);
  strictEqual(C.data[0][0].imaginary, 2);
  strictEqual(C.data[1][1].real, 7);
  strictEqual(C.data[1][1].imaginary, 6);
  const D = A.sub(B);
  strictEqual(D.data[0][1].real, 3);
  strictEqual(D.data[0][1].imaginary, 3);
});

test('Matrix scalar', () => {
  const A = new Matrix([
    [new Complex(1, 2), new Complex(3, 4)],
    [new Complex(5, 6), new Complex(7, 8)],
  ]);
  const C = Matrix.scalar(A, 2);
  strictEqual(C.data[0][0].real, 2);
  strictEqual(C.data[0][0].imaginary, 4);
  strictEqual(C.data[1][1].real, 14);
  strictEqual(C.data[1][1].imaginary, 16);
  const D = A.scalar(3);
  strictEqual(D.data[0][1].real, 9);
  strictEqual(D.data[0][1].imaginary, 12);
});

test('Matrix frobeniusNormSquared instance', () => {
  const A = new Matrix([
    [new Complex(1, 2), new Complex(3, 4)],
    [new Complex(5, 6), new Complex(7, 8)],
  ]);
  // 1^2+2^2 + 3^2+4^2 + 5^2+6^2 + 7^2+8^2 = 204
  strictEqual(A.frobeniusNormSquared(), 204);
  strictEqual(Matrix.zeros(2, 2).frobeniusNormSquared(), 0);
});

test('Matrix dimension mismatch throws', () => {
  const A = Matrix.identity(2);
  const B = Matrix.identity(3);
  throws(() => Matrix.add(A, B), Error);
  throws(() => Matrix.sub(A, B), Error);
  throws(() => A.add(B), Error);
  throws(() => A.sub(B), Error);
  const C = new Matrix([
    [new Complex(1, 0), new Complex(0, 0)],
    [new Complex(0, 0), new Complex(1, 0)],
    [new Complex(0, 0), new Complex(0, 0)],
  ]);
  throws(() => Matrix.multiply(A, C), Error);
});

test('Matrix NaN and Infinity input edge cases', () => {
  const N = new Matrix([
    [new Complex(NaN, 0), new Complex(0, 0)],
    [new Complex(0, 0), new Complex(1, 0)],
  ]);
  const I2 = Matrix.identity(2);
  const prod = Matrix.multiply(N, I2);
  ok(Number.isNaN(prod.data[0][0].real));
  const infNorm = new Matrix([
    [new Complex(Infinity, 0), new Complex(0, 0)],
    [new Complex(0, 0), new Complex(0, 0)],
  ]);
  ok(!Number.isFinite(infNorm.frobeniusNormSquared()));
});

// ---- isUnitary: norm (not squared norm) against tolerance (spec: ||G^H G - I||_F < 1e-12)

const R2 = 1 / Math.sqrt(2);

function m2(a, b, c, d) {
  return new Matrix([[a, b], [c, d]]);
}

function matApprox(a, b, tol = 1e-12) {
  strictEqual(a.rows, b.rows);
  strictEqual(a.cols, b.cols);
  for (let i = 0; i < a.rows; i++) {
    for (let j = 0; j < a.cols; j++) {
      ok(Math.abs(a.data[i][j].real - b.data[i][j].real) <= tol, `re[${i}][${j}]`);
      ok(Math.abs(a.data[i][j].imaginary - b.data[i][j].imaginary) <= tol, `im[${i}][${j}]`);
    }
  }
}

const HM = m2(new Complex(R2), new Complex(R2), new Complex(R2), new Complex(-R2));
const XM = m2(new Complex(0), new Complex(1), new Complex(1), new Complex(0));
const ZM = m2(new Complex(1), new Complex(0), new Complex(0), new Complex(-1));

test('Matrix isUnitary accepts H and X', () => {
  ok(Matrix.isUnitary(HM));
  ok(Matrix.isUnitary(XM));
});

test('Matrix isUnitary rejects a perturbation with Frobenius norm ~1e-7', () => {
  // U = diag(1+e, 1): U^H U - I = diag(2e + e^2, 0), norm ~ 2e = 1e-7.
  // Squared norm ~ 1e-14 < 1e-12 would wrongly pass; the norm must be compared.
  const e = 5e-8;
  const U = m2(new Complex(1 + e), new Complex(0), new Complex(0), new Complex(1));
  const diff = Matrix.sub(U.conjugateTranspose().multiply(U), Matrix.identity(2));
  const norm = Math.sqrt(diff.frobeniusNormSquared());
  ok(norm > 9e-8 && norm < 1.1e-7, `norm ${norm}`);
  ok(!Matrix.isUnitary(U));
});

test('Matrix isUnitary accepts a perturbation well below tolerance and honours tolerance arg', () => {
  const U = m2(new Complex(1 + 1e-14), new Complex(0), new Complex(0), new Complex(1));
  ok(Matrix.isUnitary(U));
  const V = m2(new Complex(1 + 5e-8), new Complex(0), new Complex(0), new Complex(1));
  ok(Matrix.isUnitary(V, 1e-6));
});

test('Matrix isUnitary rejects non-unitary scaling of H', () => {
  ok(!Matrix.isUnitary(Matrix.scalar(HM, new Complex(1.001))));
});

test('Matrix isUnitary on a non-square matrix is false or throws, never true', () => {
  const rect = new Matrix([
    [new Complex(1), new Complex(0), new Complex(0)],
    [new Complex(0), new Complex(1), new Complex(0)],
  ]);
  let result = false;
  try {
    result = Matrix.isUnitary(rect);
  } catch (e) {
    result = false;
  }
  strictEqual(result, false);
});

// ---- multiply beyond identity (computed by hand)

test('Matrix multiply H*H = I', () => {
  matApprox(HM.multiply(HM), Matrix.identity(2));
});

test('Matrix multiply X*Z = [[0,-1],[1,0]] (= -iY) and Z*X = its negative', () => {
  const xz = XM.multiply(ZM);
  matApprox(xz, m2(new Complex(0), new Complex(-1), new Complex(1), new Complex(0)));
  const zx = ZM.multiply(XM);
  matApprox(zx, m2(new Complex(0), new Complex(1), new Complex(-1), new Complex(0)));
});

test('Matrix multiply complex entries: [[i,1],[0,2]] * [[1,i],[i,0]]', () => {
  // row0: (i*1 + 1*i, i*i + 1*0) = (2i, -1); row1: (0 + 2i, 0) = (2i, 0)
  const A = m2(new Complex(0, 1), new Complex(1), new Complex(0), new Complex(2));
  const B = m2(new Complex(1), new Complex(0, 1), new Complex(0, 1), new Complex(0));
  matApprox(A.multiply(B), m2(new Complex(0, 2), new Complex(-1), new Complex(0, 2), new Complex(0)));
});

test('Matrix multiply non-square shapes: (2x3)*(3x1)', () => {
  const A = new Matrix([
    [new Complex(1), new Complex(2), new Complex(3)],
    [new Complex(4), new Complex(5), new Complex(6)],
  ]);
  const v = new Matrix([[new Complex(1)], [new Complex(0, 1)], [new Complex(-1)]]);
  // row0: 1 + 2i - 3 = -2 + 2i; row1: 4 + 5i - 6 = -2 + 5i
  matApprox(A.multiply(v), new Matrix([[new Complex(-2, 2)], [new Complex(-2, 5)]]));
});
