import { test } from 'node:test';
import { strictEqual, throws, ok, deepStrictEqual } from 'assert';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { Selection } from '../../src/editor/Selection.js';
import { gatesInSelection, copySelection, deleteSelection, pasteClip } from '../../src/editor/_clipboard.js';

const col = (...gates) => new GateColumn({ gates });
const inner = new Circuit({ numQubits: 2, columns: [col(new Gate({ name: 'H', target: 0 }))] });
const base = () => new Circuit({
  numQubits: 4,
  columns: [
    col(new Gate({ name: 'H', target: 0 }), new Gate({ name: 'X', target: 3 })),
    col(new Gate({ name: 'CNOT', target: 2, controls: [{ row: 1, on: true }] })),
    col(new Gate({ subcircuit: 'B', target: 1, rowSpan: 2 })),
    col(),
  ],
  subcircuits: { B: inner },
});

test('gates are picked by target cell, boxes by any covered cell', () => {
  const c = base();
  strictEqual(gatesInSelection(c, Selection.ofCell(0, 0)).length, 1);
  strictEqual(gatesInSelection(c, Selection.ofCell(1, 1)).length, 0, 'control cell alone does not pick');
  strictEqual(gatesInSelection(c, Selection.ofCell(1, 2)).length, 1);
  strictEqual(gatesInSelection(c, Selection.ofCell(2, 2)).length, 1);
  strictEqual(gatesInSelection(c, Selection.ofRows(3)).length, 1);
  strictEqual(gatesInSelection(c, Selection.ofColumns(0, 3)).length, 4);
});

test('copySelection is relative to its top-left and null when empty', () => {
  const c = base();
  strictEqual(copySelection(c, Selection.ofCell(3, 3)), null);
  const clip = copySelection(c, Selection.ofColumns(1, 2));
  strictEqual(clip.columnCount, 2);
  strictEqual(clip.rowCount, 2);
  deepStrictEqual(clip.origin, { column: 1, row: 1 });
  strictEqual(clip.columns[0][0].target, 1);
  deepStrictEqual(clip.columns[0][0].controls, [{ row: 0, on: true }]);
  ok(clip.subcircuits.B);
});

test('deleteSelection removes picked gates only', () => {
  const c = base();
  const next = deleteSelection(c, Selection.ofRows(0));
  strictEqual(next.columns[0].gates.length, 1);
  strictEqual(next.columns[1].gates.length, 1);
  strictEqual(deleteSelection(c, Selection.ofCell(3, 3)), c);
});

test('paste merges into a free column and inserts when rows clash', () => {
  const c = base();
  const clip = copySelection(c, Selection.ofCell(0, 0));
  const merged = pasteClip(c, clip, 3, 2);
  strictEqual(merged.columns.length, 4);
  strictEqual(merged.columns[3].gates[0].target, 2);
  const clash = pasteClip(c, clip, 0, 3);
  strictEqual(clash.columns.length, 5);
  strictEqual(clash.columns[0].gates[0].target, 3);
  strictEqual(clash.columns[1].gates[0].name, 'H');
  const beyond = pasteClip(c, clip, 6, 0);
  strictEqual(beyond.columns.length, 7);
  strictEqual(beyond.columns[6].gates[0].name, 'H');
});

test('insert mode always adds fresh columns (duplicate)', () => {
  const c = base();
  const clip = copySelection(c, Selection.ofCell(0, 0));
  const dup = pasteClip(c, clip, 3, 0, { insert: true });
  strictEqual(dup.columns.length, 5);
  strictEqual(dup.columns[3].gates[0].name, 'H');
  strictEqual(dup.columns[4].gates.length, 0);
});

test('paste refuses missing clips, overflow rows and conflicting subcircuits', () => {
  const c = base();
  throws(() => pasteClip(c, null, 0, 0), /empty/);
  const tall = copySelection(c, Selection.ofColumns(2));
  throws(() => pasteClip(c, tall, 0, 3), /rows/);
  throws(() => pasteClip(c, tall, -1, 0), RangeError);
  const other = new Circuit({ numQubits: 4, columns: [col()], subcircuits: { B: new Circuit({ numQubits: 2, columns: [col(new Gate({ name: 'X', target: 0 }))] }) } });
  throws(() => pasteClip(other, tall, 0, 0), /different definition/);
  const plain = new Circuit({ numQubits: 4, columns: [] });
  const into = pasteClip(plain, tall, 0, 1);
  ok(into.subcircuits.B.isEqualTo(inner));
  strictEqual(into.columns[0].gates[0].target, 1);
});

const twoStep = new Circuit({ numQubits: 2, columns: [col(new Gate({ name: 'H', target: 0 })), col(new Gate({ name: 'X', target: 1 }))] });
const spanned = () => new Circuit({
  numQubits: 4,
  columns: [col(new Gate({ subcircuit: 'T', target: 0, rowSpan: 2, expanded: true })), col(new Gate({ name: 'H', target: 3 }))],
  subcircuits: { T: twoStep },
});

test('an expanded box is picked from a span cell and copied with its flag and full width', () => {
  const c = spanned();
  strictEqual(gatesInSelection(c, Selection.ofCell(1, 1)).length, 1);
  const clip = copySelection(c, Selection.ofCell(0, 0));
  strictEqual(clip.columnCount, 2, 'the span counts toward the clip width');
  strictEqual(clip.columns[0][0].expanded, true);
});

test('pasting onto rows a span covers throws a readable error instead of building a bad layout', () => {
  const c = spanned();
  const clip = copySelection(c, Selection.ofCell(1, 3));
  throws(() => pasteClip(c, clip, 1, 0), /Expanded 'T'/);
  strictEqual(pasteClip(c, clip, 1, 2).columns[1].gates.length, 2, 'free rows beside the span merge');
});

test('a collapsed multi-step box is never merged into an occupied column', () => {
  const c = new Circuit({ numQubits: 4, columns: [col(new Gate({ name: 'H', target: 3 }))], subcircuits: { T: twoStep } });
  const clip = Object.freeze({ columnCount: 1, rowCount: 2, origin: { column: 0, row: 0 }, columns: [[new Gate({ subcircuit: 'T', target: 0, rowSpan: 2 })]], subcircuits: { T: twoStep } });
  const pasted = pasteClip(c, clip, 0, 0);
  strictEqual(pasted.columns.length, 2);
  strictEqual(pasted.columns[0].gates[0].subcircuit, 'T');
});
