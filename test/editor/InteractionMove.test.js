// Mirrors the moveGate fallback path of src/editor/Interaction.js (split from Interaction.test.js: size cap).
import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { Interaction } from '../../src/editor/Interaction.js';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';

test('moveGate fallback keeps anti-control flags when controls must be re-allocated', () => {
  const i = new Interaction();
  // X on row 0 with an anti-control on row 2 (3 qubits). Moving the target to row 1 shifts the
  // control off the grid, so the controls are re-placed on free rows; "off" must survive.
  const gate = new Gate({ name: 'X', target: 0, controls: [{ row: 2, on: false }] });
  const c = new Circuit({ numQubits: 3, columns: [new GateColumn({ gates: [gate] })] });
  const moved = i.moveGate(c, 0, 0, 0, 1);
  strictEqual(moved.conflict, false);
  const g = moved.circuit.columns[0].gates[0];
  strictEqual(g.target, 1);
  deepStrictEqual(g.controls.map((k) => k.on), [false]);
});

test('moveGate returns a conflict for invalid destinations instead of dropping or throwing', () => {
  const i = new Interaction();
  const c = new Circuit({ numQubits: 3, columns: [new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] })] });
  for (const [nc, nr] of [[0, -1], [0, 1.5], [0, 5], [-1, 1], [0.5, 1], [NaN, 1]]) {
    const r = i.moveGate(c, 0, 0, nc, nr);
    strictEqual(r.conflict, true);
    strictEqual(r.circuit, null);
  }
  strictEqual(i.moveGate(c, 0, 0, 4, 1).conflict, false);
});
