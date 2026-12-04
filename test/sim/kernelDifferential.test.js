// =============================================================================
// test/sim/kernelDifferential.test.js
// Differential harness: the real sim pipeline (applyColumn / evaluate /
// StepTrace) versus the naive full-matrix reference (test/helpers) for every
// op, n = 1..6, six amplitude profiles, tolerance 1e-12 (CONVENTIONS section 12).
// =============================================================================

import { test } from 'node:test';
import { ok, strictEqual } from 'assert';
import { mulberry32 } from '../helpers/mulberry32.js';
import {
  PROFILES, applyReference, simulateReference, randomState,
} from '../helpers/naiveReference.js';
import { applyColumn } from '../../src/sim/_stepTraceApply.js';
import { evaluate } from '../../src/sim/_Evaluator.js';
import { StepTrace } from '../../src/sim/StepTrace.js';
import { flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { Circuit } from '../../src/circuit/Circuit.js';

// Seal-and-seed the GateRegistry.
import '../../src/_main.js';

const TOL = 1e-12;
const FIXED = ['H', 'X', 'Y', 'Z', 'S', 'T', 'I'];
const ROT = ['Rx', 'Ry', 'Rz'];
const THETAS = [-2.7, 0.9, 7.3, -11.1];

function scheduleOf(instrs, n) {
  const columns = instrs.map((i) => new GateColumn({
    gates: [new Gate({
      name: i.gateId, target: i.target, controls: i.controls || [],
      target2: i.target2, thetaRad: i.thetaRad,
    })],
  }));
  return scheduleColumns(flattenCircuit(new Circuit({ numQubits: n, columns })));
}

function otherRows(n, exclude, rng, count) {
  const pool = [];
  for (let q = 0; q < n; q++) if (!exclude.includes(q)) pool.push(q);
  const picked = [];
  while (picked.length < count && pool.length > 0) {
    picked.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  return picked;
}

function buildOps(n, rng) {
  const ops = [];
  const add = (gateId, target, controls, extra) => {
    ops.push({ gateId, target, controls, ...extra });
  };
  for (let t = 0; t < n; t++) {
    for (const g of FIXED) add(g, t, []);
    for (const g of ROT) for (const th of THETAS) add(g, t, [], { thetaRad: th });
    const unary = [['H', undefined], ['T', undefined], ['Y', undefined],
      ['Rx', -3.3], ['Ry', 6.9], ['Rz', 1.1]];
    for (const [g, th] of unary) {
      const extra = th === undefined ? {} : { thetaRad: th };
      const rows = otherRows(n, [t], rng, 2);
      if (rows.length >= 1) {
        add(g, t, [{ row: rows[0], on: true }], extra);
        add(g, t, [{ row: rows[0], on: false }], extra);
      }
      if (rows.length >= 2) {
        add(g, t, [{ row: rows[0], on: true }, { row: rows[1], on: false }], extra);
        add(g, t, [{ row: rows[0], on: false }, { row: rows[1], on: false }], extra);
        add(g, t, [{ row: rows[0], on: true }, { row: rows[1], on: true }], extra);
      }
    }
  }
  for (let c = 0; c < n; c++) {
    for (let t = 0; t < n; t++) {
      if (c === t) continue;
      for (const on of [true, false]) {
        add('CNOT', t, [{ row: c, on }]);
        add('CZ', t, [{ row: c, on }]);
      }
      add('SWAP', c, [], { target2: t });
    }
  }
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) {
      for (let t = 0; t < n; t++) {
        if (a === b || a === t || b === t) continue;
        const onA = rng() < 0.5;
        const onB = rng() < 0.5;
        add('Toffoli', t, [{ row: a, on: true }, { row: b, on: true }]);
        add('Toffoli', t, [{ row: a, on: onA }, { row: b, on: onB }]);
      }
    }
  }
  return ops;
}

function describeOp(op) {
  const ctl = (op.controls || []).map((c) => `${c.on ? '' : '!'}${c.row}`).join(',');
  return `${op.gateId}(t=${op.target}${op.target2 === undefined ? '' : `,t2=${op.target2}`}`
    + `${op.thetaRad === undefined ? '' : `,th=${op.thetaRad}`}${ctl ? `,c=${ctl}` : ''})`;
}

function expectClose(actual, expected, label) {
  for (let i = 0; i < expected.re.length; i++) {
    ok(Math.abs(actual.re[i] - expected.re[i]) <= TOL, `${label} re[${i}]: ${actual.re[i]} vs ${expected.re[i]}`);
    ok(Math.abs(actual.im[i] - expected.im[i]) <= TOL, `${label} im[${i}]: ${actual.im[i]} vs ${expected.im[i]}`);
  }
}

for (let n = 1; n <= 6; n++) {
  test(`applyColumn matches naive reference for every op, all profiles (n=${n})`, () => {
    const rng = mulberry32(0xd1ff + n);
    const ops = buildOps(n, rng);
    ok(ops.length > 0);
    for (const op of ops) {
      const schedule = scheduleOf([op], n);
      for (const profile of PROFILES) {
        const init = randomState(rng, n, profile);
        const expected = applyReference(init.re, init.im, op, n);
        const re = Float64Array.from(init.re);
        const im = Float64Array.from(init.im);
        applyColumn(re, im, n, schedule[0]);
        expectClose({ re, im }, expected, `n=${n} ${profile} ${describeOp(op)}`);
      }
    }
  });
}

// Entangling, complex-phase preparation from |0...0>, built from real gates.
function prepOps(n, rng) {
  const prep = [];
  for (let q = 0; q < n; q++) {
    prep.push({ gateId: 'Ry', target: q, controls: [], thetaRad: rng() * 6 - 3 });
    prep.push({ gateId: 'Rz', target: q, controls: [], thetaRad: rng() * 6 - 3 });
  }
  for (let q = 0; q + 1 < n; q++) {
    prep.push({ gateId: 'CNOT', target: q + 1, controls: [{ row: q, on: true }] });
    prep.push({ gateId: 'T', target: q, controls: [] });
  }
  return prep;
}

for (let n = 1; n <= 6; n++) {
  test(`evaluate and StepTrace match naive reference after entangling prep (n=${n})`, () => {
    const rng = mulberry32(0xe7a1 + n);
    const ops = buildOps(n, rng);
    const re0 = new Float64Array(1 << n);
    re0[0] = 1;
    const im0 = new Float64Array(1 << n);
    const picks = ops.filter((_, k) => k % 3 === 0);
    for (const op of picks) {
      const seq = [...prepOps(n, rng), op];
      const expected = simulateReference(seq, n, re0, im0);
      const schedule = scheduleOf(seq, n);
      const sv = evaluate(schedule, n);
      expectClose({ re: sv.getRawRe(), im: sv.getRawIm() }, expected, `evaluate n=${n} ${describeOp(op)}`);
      const trace = StepTrace.evaluate(schedule, n);
      const snap = trace.getSnapshot(trace.scheduleLength);
      expectClose(snap, expected, `StepTrace n=${n} ${describeOp(op)}`);
    }
  });
}

function snapshotOf(n, rng) {
  const s = randomState(rng, n, 'fully-complex');
  return { re: s.re, im: s.im };
}

test('anti-controlled CNOT regression: |00> with anti-control on row 0 flips row 1', () => {
  const schedule = scheduleOf([{ gateId: 'CNOT', target: 1, controls: [{ row: 0, on: false }] }], 2);
  const sv = evaluate(schedule, 2);
  strictEqual(sv.getRe(2), 1);
  strictEqual(sv.getRe(0), 0);
});

test('bit-identity: non-matching indices are untouched (Object.is on re and im)', () => {
  const n = 4;
  const rng = mulberry32(77);
  const cases = [
    { gateId: 'CNOT', target: 2, controls: [{ row: 0, on: true }] },
    { gateId: 'CNOT', target: 2, controls: [{ row: 0, on: false }] },
    { gateId: 'CZ', target: 3, controls: [{ row: 1, on: true }] },
    { gateId: 'CZ', target: 3, controls: [{ row: 1, on: false }] },
    { gateId: 'Toffoli', target: 3, controls: [{ row: 0, on: true }, { row: 2, on: true }] },
    { gateId: 'Toffoli', target: 3, controls: [{ row: 0, on: false }, { row: 2, on: true }] },
    { gateId: 'H', target: 1, controls: [{ row: 3, on: true }] },
    { gateId: 'Ry', target: 1, controls: [{ row: 3, on: false }], thetaRad: 0.7 },
  ];
  for (const op of cases) {
    const init = snapshotOf(n, rng);
    const re = Float64Array.from(init.re);
    const im = Float64Array.from(init.im);
    applyColumn(re, im, n, scheduleOf([op], n)[0]);
    const fires = (i) => op.controls.every((c) => (((i >> c.row) & 1) === 1) === c.on);
    for (let i = 0; i < 1 << n; i++) {
      if (!fires(i)) {
        ok(Object.is(re[i], init.re[i]) && Object.is(im[i], init.im[i]), `${describeOp(op)} index ${i} changed`);
      }
    }
  }
});

test('endianness n=3: H on row 1 mixes exactly pairs {0,2},{1,3},{4,6},{5,7}', () => {
  const n = 3;
  const base = { re: new Float64Array(8), im: new Float64Array(8) };
  const schedule = scheduleOf([{ gateId: 'H', target: 1, controls: [] }], n);
  const pairs = [[0, 2], [1, 3], [4, 6], [5, 7]];
  for (const [a, b] of pairs) {
    for (const [src, other] of [[a, b], [b, a]]) {
      const re = Float64Array.from(base.re);
      const im = Float64Array.from(base.im);
      re[src] = 1;
      applyColumn(re, im, n, schedule[0]);
      for (let i = 0; i < 8; i++) {
        const inPair = i === a || i === b;
        ok(inPair ? Math.abs(Math.abs(re[i]) - Math.SQRT1_2) <= TOL : re[i] === 0 && im[i] === 0,
          `src=${src} amplitude at ${i} (partner ${other})`);
      }
    }
  }
});
