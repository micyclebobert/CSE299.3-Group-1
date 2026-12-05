// Shared fixtures for the structure-planner tests: definitions of different lengths, a nested one,
// and checks that every circuit a plan returns is valid and (optionally) keeps the final state.
import { strictEqual, ok } from 'assert';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { layoutConflicts, widthTable } from '../../src/circuit/_boxLayout.js';
import { evaluate } from '../../src/sim/_Evaluator.js';
import '../../src/_main.js';

export const col = (...gates) => new GateColumn({ gates });
export const H = (t) => new Gate({ name: 'H', target: t });
export const X = (t) => new Gate({ name: 'X', target: t });
export const Z = (t) => new Gate({ name: 'Z', target: t });
export const CNOT = (c, t) => new Gate({ name: 'CNOT', target: t, controls: [{ row: c, on: true }] });
export const box = (name, target, rowSpan, expanded = false) => new Gate({ subcircuit: name, target, rowSpan, expanded });

// A: 1 row, 3 steps. B: 1 row, 2 steps. One: 1 row, 1 step. Bell: 2 rows, 2 steps.
export const A = new Circuit({ numQubits: 1, columns: [col(H(0)), col(X(0)), col(H(0))] });
export const B = new Circuit({ numQubits: 1, columns: [col(X(0)), col(H(0))] });
export const One = new Circuit({ numQubits: 1, columns: [col(H(0))] });
export const Bell = new Circuit({ numQubits: 2, columns: [col(H(0)), col(CNOT(0, 1))] });
// N: 2 rows; contains an expanded A on row 0, so it runs 3 steps.
export const N = new Circuit({
  numQubits: 2, columns: [col(box('A', 0, 1, true), X(1)), col(H(1)), col(Z(1))], subcircuits: { A },
});
export const TABLE = { A, B, One, Bell, N };

export const make = (numQubits, columns) => new Circuit({ numQubits, columns, subcircuits: TABLE });

export function stateOf(circuit) {
  const state = evaluate(scheduleColumns(flattenCircuit(circuit)), circuit.numQubits);
  return { re: [...state.getRawRe()], im: [...state.getRawIm()] };
}

export function sameState(a, b) {
  const x = stateOf(a);
  const y = stateOf(b);
  strictEqual(x.re.length, y.re.length);
  for (let i = 0; i < x.re.length; i++) {
    ok(Math.abs(x.re[i] - y.re[i]) < 1e-12 && Math.abs(x.im[i] - y.im[i]) < 1e-12, `amplitude ${i} differs`);
  }
}

export const isValid = (circuit) => circuit instanceof Circuit && layoutConflicts(circuit.columns, widthTable(circuit.subcircuits)).length === 0;

// Every circuit a plan carries constructs and has no layout conflict.
export function assertValidPlan(plan) {
  if (plan.ok) { ok(isValid(plan.circuit)); return; }
  ok(plan.title && plan.reason, 'a blocked plan explains itself');
  ok(Array.isArray(plan.conflicts));
  for (const o of plan.options) {
    ok(isValid(o.circuit), `option ${o.id} is valid`);
    ok(o.label && o.detail && o.message, `option ${o.id} is described`);
  }
  strictEqual(new Set(plan.options.map((o) => o.id)).size, plan.options.length, 'option ids are unique');
}

export const boxes = (circuit) => circuit.columns.flatMap((c, i) => c.gates.filter((g) => g.subcircuit !== undefined).map((g) => ({ gate: g, column: i })));
export const byId = (plan, id) => plan.options.find((o) => o.id === id);
