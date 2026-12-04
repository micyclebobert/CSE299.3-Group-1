import { test } from 'node:test';
import { ok, strictEqual, deepStrictEqual } from 'assert';
import '../../src/_main.js';
import { exampleCatalog } from '../../src/examples/exampleCatalog.js';
import { Serializer } from '../../src/circuit/Serializer.js';
import { flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { evaluate } from '../../src/sim/_Evaluator.js';

const run = (circuit) => evaluate(scheduleColumns(flattenCircuit(circuit)), circuit.numQubits);
const examples = exampleCatalog();
const byId = (id) => examples.find((e) => e.id === id);
const sizeOf = (id, n) => byId(id).sizes.find((s) => s.numQubits === n);
const marginal = (state, row) => {
  let p = 0;
  for (let i = 0; i < state.size(); i += 1) if ((i >> row) & 1) p += state.probability(i);
  return p;
};
const allVariants = () => examples.flatMap((e) => (e.sizes ? e.sizes : [e]));

test('ids are unique and every example has text, tags and a qubit count', () => {
  strictEqual(new Set(examples.map((e) => e.id)).size, examples.length);
  ok(examples.length >= 10);
  for (const e of examples) {
    ok(e.title && e.description && e.note, e.id);
    ok(e.tags.length > 0, e.id);
    strictEqual(e.numQubits, e.circuit.numQubits);
  }
});

test('Grover and QFT offer sizes 2 to 5, and the default is one of them', () => {
  for (const id of ['grover', 'qft']) {
    const e = byId(id);
    deepStrictEqual(e.sizes.map((s) => s.numQubits), [2, 3, 4, 5]);
    ok(e.sizes.some((s) => s.numQubits === e.numQubits && s.circuit === e.circuit), id);
  }
});

test('every example variant serializes round-trip and simulates to a normalised state', () => {
  for (const e of allVariants()) {
    const back = Serializer.fromJson(Serializer.toJson(e.circuit));
    ok(back.isEqualTo(e.circuit), e.title);
    const state = run(e.circuit);
    let sum = 0;
    for (let i = 0; i < state.size(); i += 1) sum += state.probability(i);
    ok(Math.abs(sum - 1) < 1e-9, `${e.title} sums to ${sum}`);
  }
});

test('Grover finds the marked state |11…1⟩ with the highest probability for every n', () => {
  for (let n = 2; n <= 5; n++) {
    const state = run(sizeOf('grover', n).circuit);
    const marked = 2 ** n - 1;
    let best = 0;
    for (let i = 0; i < state.size(); i += 1) if (state.probability(i) > state.probability(best)) best = i;
    strictEqual(best, marked, `grover n=${n}`);
    ok(state.probability(marked) > 0.9, `grover n=${n} marked probability`);
  }
});

test('QFT outputs are uniform over 2^n outcomes for every n', () => {
  for (let n = 2; n <= 5; n++) {
    const state = run(sizeOf('qft', n).circuit);
    for (let i = 0; i < state.size(); i += 1) {
      ok(Math.abs(state.probability(i) - 1 / 2 ** n) < 1e-9, `qft n=${n} outcome ${i}`);
    }
  }
});

test('Shor order finding (N = 15) uses 12 qubits and peaks at count values 0, 2, 4, 6', () => {
  const shorEntry = byId('shor-15');
  strictEqual(shorEntry.numQubits, 12);
  const state = run(shorEntry.circuit);
  const countBits = 3;
  const weight = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < state.size(); i += 1) weight[i & ((1 << countBits) - 1)] += state.probability(i);
  for (const x of [0, 2, 4, 6]) ok(Math.abs(weight[x] - 0.25) < 1e-9, `count ${x}`);
  ok(Math.abs(weight[1] + weight[3] + weight[5] + weight[7]) < 1e-9, 'odd count values stay empty');
});

test('deterministic protocols deliver what their notes claim', () => {
  const sd = run(byId('superdense').circuit);
  ok(Math.abs(sd.probability(3) - 1) < 1e-9);
  const tp = run(byId('teleportation').circuit);
  ok(Math.abs(marginal(tp, 2) - Math.sin(0.5) ** 2) < 1e-9);
  const bv = run(byId('bernstein-vazirani').circuit);
  ok(Math.abs(marginal(bv, 0) - 1) < 1e-9 && Math.abs(marginal(bv, 2) - 1) < 1e-9 && marginal(bv, 1) < 1e-9);
  const g2 = run(sizeOf('grover', 2).circuit);
  ok(Math.abs(g2.probability(3) - 1) < 1e-9);
  const kick = run(byId('kickback').circuit);
  ok(Math.abs(marginal(kick, 0) - 1) < 1e-9);
});
