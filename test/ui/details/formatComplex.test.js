import { test } from 'node:test';
import { strictEqual } from 'assert';
import { formatComplex, formatReal, formatPhase } from '../../../src/ui/details/formatComplex.js';

const R2 = Math.SQRT1_2;

test('real values: integers, fractions, 1/sqrt2, decimals', () => {
  strictEqual(formatReal(0), '0');
  strictEqual(formatReal(1), '1');
  strictEqual(formatReal(-1), '-1');
  strictEqual(formatReal(0.5), '1/2');
  strictEqual(formatReal(-0.25), '-1/4');
  strictEqual(formatReal(R2), '1/√2');
  strictEqual(formatReal(-R2), '-1/√2');
  strictEqual(formatReal(0.5 * R2), '1/(2√2)');
  strictEqual(formatReal(0.123456), '0.123');
  strictEqual(formatReal(1e-12), '0');
});

test('purely real and purely imaginary', () => {
  strictEqual(formatComplex({ re: 1, im: 0 }), '1');
  strictEqual(formatComplex({ re: 0, im: 1 }), 'i');
  strictEqual(formatComplex({ re: 0, im: -1 }), '-i');
  strictEqual(formatComplex({ re: 0, im: R2 }), 'i/√2');
  strictEqual(formatComplex({ re: 0, im: 0.3 }), '0.3i');
  strictEqual(formatComplex({ re: 0, im: 0.75 }), '(3/4)i');
  strictEqual(formatComplex({ re: 0, im: 0 }), '0');
});

test('exact phases print as pi-fractions', () => {
  strictEqual(formatComplex({ re: R2, im: R2 }), 'e^(iπ/4)');
  strictEqual(formatComplex({ re: R2, im: -R2 }), 'e^(-iπ/4)');
  strictEqual(formatComplex({ re: -R2, im: R2 }), 'e^(i3π/4)');
  strictEqual(formatComplex({ re: 0.5, im: 0.5 }), '1/√2·e^(iπ/4)');
  strictEqual(formatComplex({ re: Math.cos(Math.PI / 3), im: Math.sin(Math.PI / 3) }), 'e^(iπ/3)');
});

test('inexact phases fall back to decimals', () => {
  strictEqual(formatComplex({ re: 0.3, im: 0.2 }), '0.3+i/5');
  strictEqual(formatComplex({ re: 0.3, im: -1 / 7 }), '0.3-i/7');
  strictEqual(formatComplex({ re: Math.cos(1), im: Math.sin(1) }), '0.54+0.841i');
});

test('formatPhase and non-finite input', () => {
  strictEqual(formatPhase(Math.PI), 'π');
  strictEqual(formatPhase(-Math.PI / 2), '-π/2');
  strictEqual(formatPhase(0), '0');
  strictEqual(formatPhase(1), '1 rad');
  strictEqual(formatComplex({ re: NaN, im: 1 }), 'NaN+1i');
});

test('parts that round to zero never print a signed zero or a zero modulus', () => {
  strictEqual(formatComplex({ re: -0.0004, im: 0 }), '0');
  strictEqual(formatComplex({ re: 0.5, im: 0.0004 }), '1/2');
  strictEqual(formatComplex({ re: 0.5, im: -0.0004 }), '1/2');
  strictEqual(formatComplex({ re: -0.0004, im: 0.5 }), 'i/2');
  strictEqual(formatComplex({ re: 1e-7, im: -1e-7 }), '0');
  strictEqual(formatComplex({ re: 0, im: -0.0004 }), '0');
  strictEqual(formatComplex({ re: 0, im: 0.0004 }), '0');
  strictEqual(formatComplex({ re: 1e-10, im: -0.0004 }), '0');
});
