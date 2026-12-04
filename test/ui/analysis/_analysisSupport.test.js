import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { flattenCircuit } from '../../../src/circuit/Flatten.js';
import { touchedRows, columnGroups, scopedGroups, buffers, describeState } from '../../../src/ui/analysis/_analysisSupport.js';
import { bellCircuit, facade, BELL_STEPS, wholeScope } from '../../helpers/analysisFixtures.js';

const groups = () => columnGroups(flattenCircuit(bellCircuit()));

test('columnGroups orders instructions by execution step', () => {
  const g = groups();
  deepStrictEqual(g.map((x) => [x.vc, x.step, x.column, x.instructions.length]), [[0, 1, 0, 1], [1, 2, 1, 1]]);
  deepStrictEqual(touchedRows(g[1].instructions[0]), [0, 1]);
});

test('scopedGroups restricts by column range and by selected rows', () => {
  const c = bellCircuit();
  const base = wholeScope(c);
  strictEqual(scopedGroups(groups(), base).length, 2);
  strictEqual(scopedGroups(groups(), { ...base, columnRange: { from: 1, to: 1 } }).length, 1);
  strictEqual(scopedGroups(groups(), { ...base, rows: [1] }).length, 1, 'H on row 0 does not touch row 1');
  strictEqual(scopedGroups(groups(), { ...base, rows: [0] }).length, 2);
});

test('buffers copies a state and describeState lists top outcomes', () => {
  const s = facade(BELL_STEPS[2]);
  const { re, im } = buffers(s);
  deepStrictEqual([...re].map((x) => +x.toFixed(3)), [0.707, 0, 0, 0.707]);
  strictEqual(im.length, 4);
  strictEqual(describeState(s), '|00⟩ 50%, |11⟩ 50%');
  strictEqual(describeState(s, 1), '|00⟩ 50% and 1 more');
  strictEqual(describeState(null), 'unknown');
});
