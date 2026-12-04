import { test } from 'node:test';
import { ok, strictEqual } from 'assert';
import '../../src/main.js';
import { exampleCatalog } from '../../src/examples/exampleCatalog.js';
import { Serializer } from '../../src/circuit/Serializer.js';
import { flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { evaluate } from '../../src/sim/Evaluator.js';

const run = (circuit) => evaluate(scheduleColumns(flattenCircuit(circuit)), circuit.numQubits);
const examples = exampleCatalog();
const byId = (id) => examples.find((e) => e.id === id);
const marginal = (state, row) => {
  let p = 0;
  for (let i = 0; i < state.size(); i += 1) if ((i >> row) & 1) p += state.probability(i);
  return p;
};

test('ids are unique and every example has text, tags and a qubit count', () => {
  strictEqual(new Set(examples.map((e) => e.id)).size, examples.length);
  ok(examples.length >= 10);
  for (const e of examples) {
    ok(e.title && e.description && e.note, e.id);
    ok(e.tags.length > 0, e.id);
    strictEqual(e.numQubits, e.circuit.numQubits);
  }
});

test('every example serializes round-trip and simulates to a normalised state', () => {
  for (const e of examples) {
    const back = Serializer.fromJson(Serializer.toJson(e.circuit));
    ok(back.isEqualTo(e.circuit), e.id);
    const state = run(e.circuit);
    let sum = 0;
    for (let i = 0; i < state.size(); i += 1) sum += state.probability(i);
    ok(Math.abs(sum - 1) < 1e-9, `${e.id} sums to ${sum}`);
  }
});

test('deterministic protocols deliver what their notes claim', () => {
  const sd = run(byId('superdense').circuit);
  ok(Math.abs(sd.probability(3) - 1) < 1e-9);
  const tp = run(byId('teleportation').circuit);
  ok(Math.abs(marginal(tp, 2) - Math.sin(0.5) ** 2) < 1e-9);
  const bv = run(byId('bernstein-vazirani').circuit);
  ok(Math.abs(marginal(bv, 0) - 1) < 1e-9 && Math.abs(marginal(bv, 2) - 1) < 1e-9 && marginal(bv, 1) < 1e-9);
  const g2 = run(byId('grover-2').circuit);
  ok(Math.abs(g2.probability(3) - 1) < 1e-9);
  const kick = run(byId('kickback').circuit);
  ok(Math.abs(marginal(kick, 0) - 1) < 1e-9);
});
