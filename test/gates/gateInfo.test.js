import { test } from 'node:test';
import { ok, strictEqual, deepStrictEqual } from 'assert';
import { gateInfo, getGateInfo, gateDescriptions, tupleToEntries } from '../../src/gates/gateInfo.js';
import { I, X, Y, Z, H, S, T } from '../../src/gates/basis.js';
import { Rx, Ry, Rz, Cu1 } from '../../src/gates/param.js';
import { gateCatalog } from '../../src/editor/gatePalette.js';
import { gateFamily } from '../../src/canvas/gateFamily.js';

const FIXED = { I, X, Y, Z, H, S, T };
const PARAM = { Rx, Ry, Rz, Cu1 };
const flat = (entries) => entries.flat().flatMap((c) => [c.re, c.im]);

test('every palette gate has complete metadata', () => {
  for (const { name } of gateCatalog().filter((e) => e.category === 'core' || e.category === 'extensions')) {
    const info = getGateInfo(name);
    ok(info, `info for ${name}`);
    for (const key of ['fullName', 'summary', 'detail', 'onZero', 'onOne']) ok(typeof info[key] === 'string' && info[key].length > 0, `${name}.${key}`);
    strictEqual(info.family, gateFamily(name));
  }
  ok(Object.isFrozen(gateInfo));
});

test('fixed matrices match the flat tuples', () => {
  for (const [name, tuple] of Object.entries(FIXED)) {
    strictEqual(gateInfo[name].matrix.kind, 'fixed');
    deepStrictEqual(flat(gateInfo[name].matrix.entries), tuple);
    deepStrictEqual(gateInfo[name].matrix.entries, tupleToEntries(tuple));
  }
});

test('parameterized matrices match the flat tuples for several angles', () => {
  for (const [name, fn] of Object.entries(PARAM)) {
    strictEqual(gateInfo[name].matrix.kind, 'param');
    for (const theta of [0, 0.7, Math.PI, -2.1]) deepStrictEqual(flat(gateInfo[name].matrix.entries(theta)), fn(theta));
  }
});

test('multi-qubit gates carry a textual matrix and no Bloch action', () => {
  for (const name of ['CNOT', 'CZ', 'SWAP', 'Toffoli']) {
    strictEqual(gateInfo[name].matrix.kind, 'text');
    ok(gateInfo[name].matrix.text.length > 0);
    strictEqual(gateInfo[name].bloch, null);
  }
  strictEqual(gateInfo.Rx.bloch.angleRad, null);
  strictEqual(gateInfo.X.bloch.axis, 'x');
});

test('lookup and descriptions', () => {
  strictEqual(getGateInfo('Nope'), null);
  strictEqual(getGateInfo('constructor'), null);
  strictEqual(gateDescriptions().H, gateInfo.H.summary);
  strictEqual(Object.keys(gateDescriptions()).length, Object.keys(gateInfo).length);
});
