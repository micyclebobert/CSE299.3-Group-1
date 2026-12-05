// Span-aware cases for src/editor/Interaction.js (split from Interaction.test.js: size cap).
import { test } from 'node:test';
import { strictEqual, ok, match } from 'assert';
import { Interaction } from '../../src/editor/Interaction.js';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { gateCatalog } from '../../src/editor/gateCatalog.js';

const H_ENTRY = gateCatalog().find((e) => e.name === 'H');
const col = (...gates) => new GateColumn({ gates });
const h = (target) => new Gate({ name: 'H', target });
const twoStep = new Circuit({ numQubits: 2, columns: [col(h(0)), col(new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] }))] });
const oneStep = new Circuit({ numQubits: 2, columns: [col(h(0), h(1))] });
const box = (name, expanded = false, target = 0) => new Gate({ subcircuit: name, target, rowSpan: 2, expanded });
const build = (columns, subcircuits = { Two: twoStep, One: oneStep }, numQubits = 4) => new Circuit({ numQubits, columns, subcircuits });
const drop = (circuit, entry, column, row) => {
  const i = new Interaction();
  i.pick(entry, 0, 0);
  return i.drop(circuit, { column, row });
};

test('clicking any cell of an expanded span selects the box and returns its anchor column', () => {
  const c = build([col(box('Two', true))]);
  const i = new Interaction();
  const inside = i.getSelectedGate(c, 1, 1);
  strictEqual(inside.conflict, false);
  strictEqual(inside.column, 0);
  strictEqual(inside.gate.subcircuit, 'Two');
  strictEqual(i.getSelectedGate(c, 1, 2).conflict, true, 'a free row of the span column is empty');
  strictEqual(i.getSelectedGate(c, 2, 0).conflict, true, 'past the span');
});

test('deleteGate through a span cell removes the box from its anchor column', () => {
  const c = build([col(h(3)), col(box('Two', true, 0))]);
  const r = new Interaction().deleteGate(c, 2, 1);
  strictEqual(r.conflict, false);
  strictEqual(r.column, 1);
  strictEqual(r.circuit.columns[1].gates.length, 0);
  strictEqual(r.circuit.columns[0].gates.length, 1);
});

test('moveGate keeps the expanded flag and the grabbed span offset', () => {
  const c = build([col(box('Two', true))]);
  const i = new Interaction();
  const r = i.moveGate(c, 1, 1, 4, 2);
  strictEqual(r.conflict, false);
  strictEqual(r.newAnchor, 3, 'grabbed one column into the span, dropped at column 4');
  const moved = r.circuit.columns[3].gates[0];
  strictEqual(moved.expanded, true);
  strictEqual(moved.target, 1, 'grabbed on its second row, dropped on row 2');
  const early = i.moveGate(c, 1, 0, 0, 0);
  strictEqual(early.conflict, true, 'anchor would be column -1');
});

test('previewConflict agrees with drop on every cell around boxes', () => {
  const layouts = [
    build([col(box('Two', true)), col(h(3))]),
    build([col(box('Two', false)), col(h(2))]),
    build([col(box('One', false)), col(h(2), h(3))]),
  ];
  const i = new Interaction();
  for (const c of layouts) {
    for (let column = 0; column < 4; column++) {
      for (let row = 0; row < 4; row++) {
        strictEqual(i.previewConflict(c, H_ENTRY, column, row), drop(c, H_ENTRY, column, row).conflict, `cell ${column},${row}`);
      }
    }
  }
});

test('gates beside an expanded box are allowed only on rows it does not cover', () => {
  const c = build([col(box('Two', true))]);
  strictEqual(drop(c, H_ENTRY, 1, 0).conflict, true);
  strictEqual(drop(c, H_ENTRY, 1, 1).conflict, true);
  strictEqual(drop(c, H_ENTRY, 1, 2).conflict, false);
  strictEqual(drop(c, H_ENTRY, 0, 2).conflict, false);
});

test('a collapsed multi-step box reserves its column with a readable reason', () => {
  const c = build([col(box('Two', false))]);
  const r = drop(c, H_ENTRY, 0, 3);
  strictEqual(r.conflict, true);
  match(r.reason, /column 1 is reserved by collapsed/);
  match(r.reason, /2 steps/);
});

test('a collapsed multi-step box needs an empty column; expanded it may share one', () => {
  const c = build([col(h(3)), col()], { Two: twoStep });
  const entry = { name: 'Two', subcircuit: true, subcircuitName: 'Two', circuit: twoStep };
  const i = new Interaction();
  const bad = i.placeBox(c, entry, 0, 0);
  strictEqual(bad.conflict, true);
  match(bad.reason, /runs 2 steps; collapsed it needs an empty column/);
  strictEqual(i.placeBox(c, entry, 1, 0).conflict, false);
  const wide = i.placeBox(c, { ...entry, expanded: true }, 0, 0);
  strictEqual(wide.conflict, false);
  ok(wide.circuit.columns[0].gates.some((g) => g.expanded));
  const inside = build([col(box('Two', true))], { Two: twoStep });
  strictEqual(i.placeBox(inside, entry, 1, 2).conflict, true, 'inside an expanded span');
});

test('a collapsed one-step box still shares its column freely', () => {
  const c = build([col(box('One', false))]);
  strictEqual(drop(c, H_ENTRY, 0, 2).conflict, false);
  strictEqual(drop(c, H_ENTRY, 0, 1).conflict, true, 'its own rows stay taken');
});
