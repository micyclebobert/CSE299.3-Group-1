import { test } from 'node:test';
import { ok, strictEqual, deepStrictEqual } from 'assert';
import { gateRotation, rotateAbout, rowRotation } from '../../../src/ui/panel/_blochRotation.js';

const near = (a, b, e = 1e-12) => Math.abs(a - b) < e;
const R = Math.SQRT1_2;
const X = [0, 0, 1, 0, 1, 0, 0, 0];
const Y = [0, 0, 0, -1, 0, 1, 0, 0];
const Z = [1, 0, 0, 0, 0, 0, -1, 0];
const H = [R, 0, R, 0, R, 0, -R, 0];
const S = [1, 0, 0, 0, 0, 0, 0, 1];
const rx = (t) => [Math.cos(t / 2), 0, 0, -Math.sin(t / 2), 0, -Math.sin(t / 2), Math.cos(t / 2), 0];
const phase = (flat, phi) => {
  const out = [];
  for (let i = 0; i < 8; i += 2) {
    out.push(flat[i] * Math.cos(phi) - flat[i + 1] * Math.sin(phi), flat[i] * Math.sin(phi) + flat[i + 1] * Math.cos(phi));
  }
  return out;
};
const expectRot = (rot, axis, angle) => {
  ok(rot);
  ok(near(rot.axis.x, axis[0]) && near(rot.axis.y, axis[1]) && near(rot.axis.z, axis[2]), JSON.stringify(rot));
  ok(near(rot.angle, angle), `angle ${rot.angle}`);
};

test('gateRotation of Pauli, H, S and Rx gates', () => {
  expectRot(gateRotation(X), [1, 0, 0], Math.PI);
  expectRot(gateRotation(Y), [0, 1, 0], Math.PI);
  expectRot(gateRotation(Z), [0, 0, 1], Math.PI);
  expectRot(gateRotation(H), [R, 0, R], Math.PI);
  expectRot(gateRotation(S), [0, 0, 1], Math.PI / 2);
  expectRot(gateRotation(rx(0.7)), [1, 0, 0], 0.7);
});

test('gateRotation ignores global phase', () => {
  expectRot(gateRotation(phase(H, 1.3)), [R, 0, R], Math.PI);
  expectRot(gateRotation(phase(rx(0.7), -2.1)), [1, 0, 0], 0.7);
  expectRot(gateRotation(phase(X, 0.4)), [1, 0, 0], Math.PI);
});

test('gateRotation returns null for identity and bad input', () => {
  strictEqual(gateRotation([1, 0, 0, 0, 0, 0, 1, 0]), null);
  strictEqual(gateRotation(phase([1, 0, 0, 0, 0, 0, 1, 0], 0.9)), null);
  strictEqual(gateRotation(null), null);
  strictEqual(gateRotation([1, 0, 0]), null);
  strictEqual(gateRotation([1, 0, 0, 0, 0, 0, NaN, 0]), null);
});

test('rotateAbout follows the right-hand rule', () => {
  const mid = rotateAbout({ x: 0, y: 0, z: 1 }, { x: 1, y: 0, z: 0 }, Math.PI / 2);
  ok(near(mid.x, 0) && near(mid.y, -1) && near(mid.z, 0));
  const s = gateRotation(S);
  const p = rotateAbout({ x: 1, y: 0, z: 0 }, s.axis, s.angle);
  ok(near(p.x, 0) && near(p.y, 1) && near(p.z, 0));
});

test('rotateAbout preserves length and does not mutate', () => {
  const v = { x: 0.2, y: -0.3, z: 0.4 };
  const r = rotateAbout(v, { x: R, y: 0, z: R }, 1.1);
  ok(near(Math.hypot(r.x, r.y, r.z), Math.hypot(0.2, 0.3, 0.4)));
  deepStrictEqual(v, { x: 0.2, y: -0.3, z: 0.4 });
});

const lookup = (name) => {
  if (name === 'X') return X;
  if (name === 'Z') return Z;
  if (name === 'H') return H;
  if (name === 'Rx') return rx(0.5);
  throw new Error('unknown');
};

test('rowRotation maps plain, controlled and aliased gates', () => {
  expectRot(rowRotation([{ gateId: 'H', target: 1, controls: [] }], 1, lookup), [R, 0, R], Math.PI);
  expectRot(rowRotation([{ gateId: 'CNOT', target: 1, controls: [{ row: 0, on: 1 }] }], 1, lookup), [1, 0, 0], Math.PI);
  expectRot(rowRotation([{ gateId: 'Toffoli', target: 2 }], 2, lookup), [1, 0, 0], Math.PI);
  expectRot(rowRotation([{ gateId: 'CZ', target: 1, controls: [{ row: 0, on: 1 }] }], 1, lookup), [0, 0, 1], Math.PI);
});

test('rowRotation returns null when row is untouched or a control', () => {
  const ins = [{ gateId: 'CNOT', target: 1, controls: [{ row: 0, on: 1 }] }];
  strictEqual(rowRotation(ins, 0, lookup), null);
  strictEqual(rowRotation(ins, 5, lookup), null);
  strictEqual(rowRotation([], 0, lookup), null);
});

test('rowRotation returns null for SWAP on target or target2', () => {
  const ins = [{ gateId: 'SWAP', target: 0, target2: 2, controls: [] }];
  strictEqual(rowRotation(ins, 0, lookup), null);
  strictEqual(rowRotation(ins, 2, lookup), null);
});

test('rowRotation returns null when lookup throws or returns nothing', () => {
  strictEqual(rowRotation([{ gateId: 'Nope', target: 0 }], 0, lookup), null);
  strictEqual(rowRotation([{ gateId: 'Nope', target: 0 }], 0, () => undefined), null);
});

test('rowRotation passes the gate name and thetaRad to lookup', () => {
  const seen = [];
  rowRotation([{ gateId: 'Rx', target: 0, thetaRad: 0.9 }], 0, (n, t) => {
    seen.push([n, t]);
    return rx(t);
  });
  deepStrictEqual(seen, [['Rx', 0.9]]);
  expectRot(rowRotation([{ gateId: 'Rx', target: 0, thetaRad: 0.9 }], 0, (n, t) => rx(t)), [1, 0, 0], 0.9);
});
