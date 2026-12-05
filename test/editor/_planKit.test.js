import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import {
  plural, rowRange, columnRange, boxRows, nameList, tryColumns, okPlan, restricted, option, obstructed, repaired, describeShift,
} from '../../src/editor/_planKit.js';
import { shiftRepair, unequipRepair } from '../../src/circuit/_layoutRepair.js';
import { make, col, H, box } from '../helpers/planFixtures.js';

test('text helpers are 1-based for columns and q-labelled for rows', () => {
  strictEqual(plural(1, 'gate'), '1 gate');
  strictEqual(plural(2, 'gate'), '2 gates');
  strictEqual(rowRange(2, 2), 'q2');
  strictEqual(rowRange(1, 3), 'q1–q3');
  strictEqual(columnRange(0, 0), 'column 1');
  strictEqual(columnRange(2, 4), 'columns 3–5');
  strictEqual(boxRows(box('Bell', 1, 2)), 'q1–q2');
  strictEqual(nameList([box('A', 0, 1), box('A', 1, 1), H(0)]), "'A', 'H'");
});

test('tryColumns returns null for an invalid layout and the circuit otherwise', () => {
  const c = make(2, [col(H(0))]);
  ok(tryColumns(c, [col(H(0)), col()]));
  strictEqual(tryColumns(c, [col(box('A', 0, 1), H(1))]), null);
  strictEqual(tryColumns(c, [col(H(1))], 1), null);
  strictEqual(tryColumns(c, [col(H(0))], 1).numQubits, 1);
});

test('plan builders: obstructed drops null options and falls back to restricted', () => {
  const circuit = make(1, []);
  strictEqual(okPlan(circuit, 'm').ok, true);
  strictEqual(restricted('T', 'R').options.length, 0);
  strictEqual(option('x', 'l', 'd', null, 'm'), null);
  const live = obstructed('T', 'R', [], [option('x', 'l', 'd', circuit, 'm', { at: 3 }), null]);
  deepStrictEqual(live.options.map((o) => [o.id, o.at]), [['x', 3]]);
  const none = obstructed('T', 'R', ['c'], [null]);
  deepStrictEqual(none.options, []);
  ok(none.reason.startsWith('R'));
  deepStrictEqual(none.conflicts, ['c']);
});

test('repaired scopes to the group first and falls back to every box', () => {
  const c = make(2, [col(box('A', 0, 1, true), H(1)), col(), col()]);
  const wide = make(2, [col(box('A', 0, 1, true), box('A', 1, 1, true)), col(), col()]);
  const cols = [col(box('A', 0, 1), H(1)), col(H(0))];
  const group = new Set([cols[0].gates[0]]);
  const result = repaired(c, cols, shiftRepair, group);
  ok(result.circuit);
  ok(result.log.length > 0);
  ok(describeShift(result.log).length > 0);
  strictEqual(repaired(wide, [col(box('A', 0, 1, true), H(1))], unequipRepair, null).removed.length, 0);
  strictEqual(describeShift([]), '');
});
