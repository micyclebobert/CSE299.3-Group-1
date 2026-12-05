import { test } from 'node:test';
import { strictEqual, match, ok } from 'assert';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { blockedAt, blockReason, insertGate, tryInsert } from '../../src/editor/_placement.js';

const col = (...gates) => new GateColumn({ gates });
const def = new Circuit({ numQubits: 2, columns: [col(new Gate({ name: 'H', target: 0 })), col(new Gate({ name: 'X', target: 1 }))] });
const withBox = (expanded) => new Circuit({
  numQubits: 4,
  columns: [col(new Gate({ subcircuit: 'D', target: 0, rowSpan: 2, expanded }))],
  subcircuits: { D: def },
});

test('blockedAt covers span rows for an expanded box and every row for a collapsed one', () => {
  const open = withBox(true);
  ok(blockedAt(open, 1).has(0) && blockedAt(open, 1).has(1));
  strictEqual(blockedAt(open, 1).has(2), false);
  const shut = withBox(false);
  strictEqual(blockedAt(shut, 0).size, 4);
  strictEqual(blockedAt(shut, 1).size, 0);
});

test('blockReason names the cause with 1-based columns', () => {
  match(blockReason(withBox(false), 0, 3), /column 1 is reserved by collapsed/);
  match(blockReason(withBox(true), 1, 0), /covered by expanded/);
  strictEqual(blockReason(withBox(true), 0, 0), 'row occupied in column');
});

test('tryInsert returns null on a layout error where insertGate throws', () => {
  const c = withBox(false);
  const clash = new Gate({ name: 'H', target: 3 });
  strictEqual(tryInsert(c, 0, clash, c.subcircuits), null);
  let threw = false;
  try { insertGate(c, 0, clash); } catch { threw = true; }
  ok(threw);
  ok(tryInsert(c, 1, clash, c.subcircuits) instanceof Circuit);
});
