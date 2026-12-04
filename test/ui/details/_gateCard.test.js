import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { gateCardModel, freeRowsFor, matrixCells, blochAction, usedRowsOf } from '../../../src/ui/details/_gateCard.js';
import { gateInfo } from '../../../src/gates/gateInfo.js';
import { findGate, hasFixedControlCount } from '../../../src/editor/gateCatalog.js';

const column = (...gates) => ({ gates });

test('usedRowsOf and freeRowsFor account for targets, controls and boxes', () => {
  const cnot = { name: 'CNOT', target: 2, controls: [{ row: 0, on: true }] };
  const box = { subcircuit: 'B', target: 3, rows: [3, 4], controls: [] };
  deepStrictEqual(usedRowsOf(cnot), [2, 0]);
  deepStrictEqual(freeRowsFor(column(cnot, box), 6), [1, 5]);
  deepStrictEqual(freeRowsFor(null, 2), [0, 1]);
});

test('fixed matrix is formatted exactly; parameterized matrix follows theta', () => {
  deepStrictEqual(matrixCells(gateInfo.X, undefined), { kind: 'grid', cells: [['0', '1'], ['1', '0']] });
  const at0 = matrixCells(gateInfo.Rz, 0);
  const atPi = matrixCells(gateInfo.Rz, Math.PI);
  ok(JSON.stringify(at0) !== JSON.stringify(atPi), 'matrix must change with theta');
  strictEqual(matrixCells(gateInfo.CNOT, undefined).kind, 'text');
  strictEqual(matrixCells(null, 0), null);
});

test('bloch action uses the gate angle or theta', () => {
  ok(blochAction(gateInfo.X, undefined).includes('π'));
  ok(blochAction(gateInfo.Rx, Math.PI / 2).includes('π/2'));
  strictEqual(blochAction(gateInfo.Rx, undefined), null);
  strictEqual(blochAction(gateInfo.CNOT, undefined), null);
  strictEqual(blochAction(gateInfo.I, undefined), 'Leaves the Bloch vector unchanged.');
});

test('gate card carries metadata, controls with their free-row options and replacements', () => {
  const gate = { name: 'CNOT', target: 2, controls: [{ row: 0, on: true }, { row: 4, on: false }] };
  const model = gateCardModel(gate, {
    info: gateInfo.CNOT, columnObj: column(gate), numQubits: 5, column: 1, row: 2,
    replacements: [{ name: 'CZ', label: 'CZ' }, { name: 'X' }],
  });
  strictEqual(model.kind, 'gate');
  strictEqual(model.title, gateInfo.CNOT.fullName);
  strictEqual(model.family, 'multi');
  strictEqual(model.parameter, null);
  deepStrictEqual(model.addableRows, [1, 3]);
  deepStrictEqual(model.controls[0], { row: 0, on: true, removable: true, options: [0, 1, 3] });
  strictEqual(model.controls[1].on, false);
  deepStrictEqual(model.replacements, [{ name: 'CZ', label: 'CZ' }, { name: 'X', label: 'X' }]);
  strictEqual(model.target2, null);
});

test('parameterized gate exposes theta and bounds; SWAP exposes target 2; box has no editors', () => {
  const rx = { name: 'Rx', target: 0, thetaRad: 1, controls: [] };
  const m = gateCardModel(rx, { info: gateInfo.Rx, bounds: { min: -3, max: 3 }, columnObj: column(rx), numQubits: 2, column: 0, row: 0 });
  deepStrictEqual(m.parameter, { thetaRad: 1, min: -3, max: 3 });
  const swap = { name: 'SWAP', target: 0, target2: 1, controls: [] };
  const s = gateCardModel(swap, { info: gateInfo.SWAP, columnObj: column(swap), numQubits: 3, column: 0, row: 0 });
  deepStrictEqual(s.target2, { row: 1, options: [1, 2] });
  const box = gateCardModel({ subcircuit: 'Bell', target: 1, rows: [1, 2], controls: [] }, { column: 4, row: 1 });
  strictEqual(box.kind, 'box');
  strictEqual(box.rowCount, 2);
  strictEqual(box.location, 'column 5, rows 1–2');
});

test('missing metadata degrades to the gate name', () => {
  const g = { name: 'Weird', target: 0, controls: [] };
  const m = gateCardModel(g, { info: null, columnObj: column(g), numQubits: 1, column: 0, row: 0 });
  strictEqual(m.title, 'Weird');
  strictEqual(m.matrix, null);
  strictEqual(m.summary, '');
});

test('SWAP and the other fixed-count gates offer no add-control rows', () => {
  ok(hasFixedControlCount(findGate('SWAP')));
  ok(hasFixedControlCount(findGate('CNOT')));
  ok(!hasFixedControlCount(findGate('H')));
  ok(!hasFixedControlCount(findGate('Rx')));
  ok(!hasFixedControlCount(null));
  const swap = { name: 'SWAP', target: 0, target2: 1, controls: [] };
  const m = gateCardModel(swap, { info: gateInfo.SWAP, columnObj: column(swap), numQubits: 3, column: 0, row: 0, lockedControls: hasFixedControlCount(findGate('SWAP')) });
  deepStrictEqual(m.addableRows, []);
});
test('locked controls cannot be removed or added', () => {
  const g = { name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] };
  const m = gateCardModel(g, { info: gateInfo.CNOT, columnObj: column(g), numQubits: 4, column: 0, row: 1, lockedControls: true });
  strictEqual(m.controls[0].removable, false);
  deepStrictEqual(m.addableRows, []);
});
