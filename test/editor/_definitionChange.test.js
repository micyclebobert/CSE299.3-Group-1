// Mirrors src/editor/_definitionChange.js 1:1 (cascade of a changed subcircuit definition).
import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { toJson, fromJson } from '../../src/circuit/Serializer.js';
import { flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { rawDocument } from '../../src/circuit/_layoutRepair.js';
import { layoutConflicts, widthTable } from '../../src/circuit/_boxLayout.js';
import { evaluate } from '../../src/sim/_Evaluator.js';
import {
  applyDefinitions, resolveDocument, resolveDocumentSync, resolveDefinitionChange, summarize, dialogRequest, chooserFromDialog,
} from '../../src/editor/_definitionChange.js';
import { refreshFromLibrary, refreshFromLibraryWithReport } from '../../src/editor/subcircuitLibrary.js';
import '../../src/_main.js';

const col = (...gates) => new GateColumn({ gates });
const H = (t) => new Gate({ name: 'H', target: t });
const X = (t) => new Gate({ name: 'X', target: t });
const Z = (t) => new Gate({ name: 'Z', target: t });
const box = (name, target, rowSpan, expanded = false) => new Gate({ subcircuit: name, target, rowSpan, expanded });
// A one-row definition with `n` Hadamard steps; a two-row definition alternates H0 / X1.
const chain = (n) => new Circuit({ numQubits: 1, columns: Array.from({ length: n }, () => col(H(0))) });
const pair = (n) => new Circuit({ numQubits: 2, columns: Array.from({ length: n }, (_, i) => col(i % 2 === 0 ? H(0) : X(1))) });
const withTable = (numQubits, columns, subcircuits) => new Circuit({ numQubits, columns, subcircuits });
const everything = (strategy) => (req) => Object.fromEntries(req.instances.map((i) => [i.id, strategy]));
const never = () => { throw new Error('choose must not be called'); };

const stateOf = (circuit) => {
  const sv = evaluate(scheduleColumns(flattenCircuit(circuit)), circuit.numQubits);
  const out = [];
  for (let i = 0; i < 2 ** circuit.numQubits; i++) out.push(sv.getRe(i), sv.getIm(i));
  return out;
};
const same = (a, b) => { const sa = stateOf(a); const sb = stateOf(b); ok(sa.every((v, i) => Math.abs(v - sb[i]) < 1e-12), 'same final state'); };
const conflictFree = (c) => ok(layoutConflicts(c.columns, widthTable(c.subcircuits)).length === 0);
const names = (c) => c.columns.map((cl) => cl.gates.map((g) => g.subcircuit ?? g.name).join('+'));

// A (2 rows, 3 steps) expanded at column 0 covers columns 0..2.
const exampleX = () => withTable(3, [col(box('A', 0, 2, true)), col(), col(), col(X(1), H(2))], { A: pair(3) });
const exampleB = () => withTable(3, [col(box('A', 0, 2, true)), col(), col(), col(box('B', 2, 1))], { A: pair(3), B: chain(5) });

test('the example: A grows 3 -> 4 steps and collides with a gate, which is named and flagged', async () => {
  const requests = [];
  const out = await resolveDocument(exampleX(), { A: pair(4) }, (r) => { requests.push(r); return everything('shift')(r); }, 'the circuit "Main"');
  strictEqual(requests.length, 1);
  const [req] = requests;
  strictEqual(req.document, 'the circuit "Main"');
  strictEqual(req.scope, null);
  deepStrictEqual(req.instances.map((i) => [i.name, i.column, i.rows, i.expanded]), [['A', 0, [0, 1], true]]);
  ok(req.instances[0].conflicts[0].includes("'A'") && req.instances[0].conflicts[0].includes("'X'"));
  conflictFree(out.circuit);
  strictEqual(out.circuit.subcircuits.A.columns.length, 4);
});

test('example, shift: later gates move right; the state equals the hand-built circuit', async () => {
  const out = await resolveDocument(exampleX(), { A: pair(4) }, everything('shift'), 'doc');
  deepStrictEqual(names(out.circuit), ['A', '', '', '', 'X+H']);
  const expected = withTable(3, [col(box('A', 0, 2, true)), col(), col(), col(), col(X(1), H(2))], { A: pair(4) });
  same(out.circuit, expected);
  ok(out.report.some((r) => r.action === 'shift' && r.document === 'doc'));
});

test('example, remove-blocking and remove-instance keep a valid circuit with the promised effect', async () => {
  const blocking = await resolveDocument(exampleX(), { A: pair(4) }, everything('remove-blocking'), 'doc');
  deepStrictEqual(names(blocking.circuit), ['A', '', '', 'H']);
  deepStrictEqual(blocking.report.map((r) => [r.action, r.name, r.column]), [['remove-blocking', 'X', 3]]);
  const gone = await resolveDocument(exampleX(), { A: pair(4) }, everything('remove-instance'), 'doc');
  deepStrictEqual(names(gone.circuit), ['', '', '', 'X+H']);
  strictEqual(Object.keys(gone.circuit.subcircuits).length, 0, 'unused definition is dropped');
  deepStrictEqual(gone.report.map((r) => [r.action, r.name]), [['remove-instance', 'A']]);
});

test('example with B (5 steps) collapsed where A now reaches: shift expands B, others remove', async () => {
  const requests = [];
  const shifted = await resolveDocument(exampleB(), { A: pair(4) }, (r) => { requests.push(r); return everything('shift')(r); }, 'doc');
  ok(requests[0].instances[0].conflicts[0].includes("'B'"));
  const b = shifted.circuit.columns[3].gates[0];
  strictEqual(b.subcircuit, 'B');
  strictEqual(b.expanded, true);
  same(shifted.circuit, withTable(3, [col(box('A', 0, 2, true)), col(), col(), col(box('B', 2, 1, true))], { A: pair(4), B: chain(5) }));
  const blocking = await resolveDocument(exampleB(), { A: pair(4) }, everything('remove-blocking'), 'doc');
  deepStrictEqual(names(blocking.circuit), ['A', '', '', '']);
  const gone = await resolveDocument(exampleB(), { A: pair(4) }, everything('remove-instance'), 'doc');
  deepStrictEqual(names(gone.circuit), ['', '', '', 'B']);
  strictEqual(gone.circuit.columns[3].gates[0].expanded, false);
});

test('collapsed 1-step instance sharing its column; the definition grows to 2 steps', async () => {
  const doc = () => withTable(2, [col(box('C', 0, 1), X(1)), col(box('C', 0, 1))], { C: chain(1) });
  const seen = [];
  const out = await resolveDocument(doc(), { C: chain(2) }, (r) => { seen.push(r); return everything('shift')(r); }, 'doc');
  strictEqual(seen[0].instances.length, 1, 'only the instance in the shared column conflicts');
  strictEqual(seen[0].instances[0].expanded, false);
  strictEqual(out.circuit.columns[0].gates.find((g) => g.subcircuit).expanded, true);
  conflictFree(out.circuit);
  same(out.circuit, withTable(2, [col(box('C', 0, 1, true), X(1)), col(), col(box('C', 0, 1))], { C: chain(2) }));
  const blocking = await resolveDocument(doc(), { C: chain(2) }, everything('remove-blocking'), 'doc');
  deepStrictEqual(names(blocking.circuit), ['C', 'C']);
  const gone = await resolveDocument(doc(), { C: chain(2) }, everything('remove-instance'), 'doc');
  deepStrictEqual(names(gone.circuit), ['X', 'C']);
});

test('several instances of one definition get independent choices', async () => {
  const doc = () => withTable(2, [col(box('C', 0, 1), X(1)), col(), col(box('C', 0, 1), Z(1))], { C: chain(1) });
  const choose = (r) => Object.fromEntries(r.instances.map((i) => [i.id, i.column === 0 ? 'remove-blocking' : 'remove-instance']));
  const out = await resolveDocument(doc(), { C: chain(2) }, choose, 'doc');
  deepStrictEqual(names(out.circuit), ['C', '', 'Z']);
  conflictFree(out.circuit);
});

test('nested growth: A grows, D (holding A) grows, the root instance of D conflicts in a second round', async () => {
  const A1 = chain(1);
  const D = withTable(1, [col(box('A', 0, 1, true)), col(X(0))], { A: A1 });
  const root = withTable(2, [col(box('D', 0, 1, true), H(1)), col(Z(1)), col(Z(0))], { A: A1, D });
  const before = toJson(root);
  const scopes = [];
  const out = await resolveDocument(root, { A: chain(2) }, (r) => { scopes.push(r.scope); return everything('shift')(r); }, 'doc');
  deepStrictEqual(scopes, ['D', null]);
  strictEqual(toJson(root), before, 'input untouched');
  conflictFree(out.circuit);
  conflictFree(out.circuit.subcircuits.D);
  const evalW = widthTable(out.circuit.subcircuits);
  strictEqual(evalW('A'), 2);
  strictEqual(evalW('D'), 3);
  ok(out.report.some((r) => r.scope === 'D') && out.report.some((r) => r.scope === null));
});

test('cancelling at the second round returns null and changes nothing', async () => {
  const A1 = chain(1);
  const D = withTable(1, [col(box('A', 0, 1, true)), col(X(0))], { A: A1 });
  const root = withTable(2, [col(box('D', 0, 1, true)), col(), col(Z(0))], { A: A1, D });
  const before = toJson(root);
  let calls = 0;
  const out = await resolveDocument(root, { A: chain(2) }, (r) => (++calls === 2 ? null : everything('shift')(r)), 'doc');
  strictEqual(out, null);
  strictEqual(calls, 2);
  strictEqual(toJson(root), before);
});

test('a resolution that cannot fit asks again: remove-blocking in D grows nothing but the root still gets asked', async () => {
  const A1 = chain(1);
  const D = withTable(1, [col(box('A', 0, 1, true)), col(X(0))], { A: A1 });
  const root = withTable(1, [col(box('D', 0, 1, true)), col(), col(Z(0))], { A: A1, D });
  const scopes = [];
  const out = await resolveDocument(root, { A: chain(2) }, (r) => { scopes.push(r.scope); return everything('remove-blocking')(r); }, 'doc');
  deepStrictEqual(scopes, ['D'], 'removing X keeps D at 2 steps: the root instance needs nothing');
  conflictFree(out.circuit);
  strictEqual(out.circuit.subcircuits.D.columns.flatMap((c) => c.gates).filter((g) => g.name === 'X').length, 0);
});

test('shrinking a shared definition never asks and never throws', async () => {
  const A3 = pair(3);
  const D = withTable(2, [col(box('A', 0, 2, true)), col(), col(), col(Z(0))], { A: A3 });
  const root = withTable(2, [col(box('D', 0, 2, true)), col(), col(), col(), col(box('A', 0, 2)), col(H(0))], { A: A3, D });
  for (const smaller of [pair(2), pair(1), new Circuit({ numQubits: 2, columns: [col()] }), new Circuit({ numQubits: 2, columns: [] })]) {
    const out = await resolveDocument(root, { A: smaller }, never, 'doc');
    conflictFree(out.circuit);
    deepStrictEqual(out.report, []);
  }
});

test('a row count change strips the boxes, in every scope, and says so', async () => {
  const D = withTable(2, [col(box('A', 0, 2)), col(H(0))], { A: pair(2) });
  const root = withTable(3, [col(box('D', 0, 2)), col(box('A', 1, 2))], { A: pair(2), D });
  const out = await resolveDocument(root, { A: chain(1) }, never, 'doc');
  deepStrictEqual(out.stripped, ['A']);
  deepStrictEqual(out.report.map((r) => [r.action, r.name]), [['strip', 'A']]);
  ok(!JSON.stringify(rawDocument(out.circuit)).includes('"A"'));
  strictEqual(out.circuit.subcircuits.A, undefined);
  ok(summarize(out.report).includes('row count'));
});

test('applyDefinitions replaces columns, pulls in the replacement table and keeps unrelated copies', () => {
  const inner = chain(1);
  const circuit = withTable(2, [col(box('A', 0, 2)), col(box('K', 0, 1))], { A: pair(2), K: chain(1) });
  const fresh = withTable(2, [col(box('K', 0, 1)), col(box('N', 1, 1))], { K: chain(4), N: inner });
  const { raw, stripped } = applyDefinitions(rawDocument(circuit), { A: fresh });
  deepStrictEqual(stripped, []);
  strictEqual(raw.defs.A.columns, fresh.columns);
  strictEqual(raw.defs.K.columns.length, 1, 'the document keeps its own K');
  strictEqual(raw.defs.N.columns, inner.columns);
  const none = applyDefinitions(rawDocument(circuit), { Missing: pair(1) });
  strictEqual(Object.keys(none.raw.defs).length, 2);
});

test('resolveDocumentSync makes room and never asks', () => {
  const out = resolveDocumentSync(exampleB(), { A: pair(4) }, 'doc');
  conflictFree(out.circuit);
  strictEqual(out.circuit.columns[3].gates[0].expanded, true);
});

test('an unanswered or unknown pick falls back to making room', async () => {
  const out = await resolveDocument(exampleX(), { A: pair(4) }, () => ({ nope: 'remove-instance' }), 'doc');
  conflictFree(out.circuit);
  strictEqual(out.circuit.columns.some((c) => c.gates.some((g) => g.subcircuit === 'A')), true);
});

// Library: X uses D uses A; the root of X and a parent document also use them.
function chainFixture() {
  const A1 = chain(1);
  const D = withTable(1, [col(box('A', 0, 1, true)), col()], { A: A1 });
  const Xi = withTable(2, [col(box('D', 0, 1, true), H(1)), col(Z(0))], { A: A1, D });
  const parent = withTable(2, [col(box('A', 0, 1, true)), col(Z(0))], { A: A1 });
  const items = [
    { name: 'A', circuit: toJson(A1) }, { name: 'D', circuit: toJson(D) }, { name: 'X', circuit: toJson(Xi) },
    { name: 'Other', circuit: toJson(chain(2)) },
  ];
  return { items, parents: [{ json: toJson(parent), label: 'Main' }], A1 };
}

test('library items resolve dependency-first with replacements flowing; parents last', async () => {
  const { items, parents } = chainFixture();
  const asked = [];
  const result = await resolveDefinitionChange({
    items, parents, name: 'A', circuit: chain(2),
    choose: (r) => { asked.push(`${r.document}|${r.scope}`); return everything('shift')(r); },
  });
  deepStrictEqual(asked, ['subcircuit "X"|null', 'the circuit "Main"|null']);
  ok(result.items.every((it) => fromJson(it.circuit)));
  strictEqual(result.items.find((it) => it.name === 'Other').circuit, items.find((it) => it.name === 'Other').circuit);
  strictEqual(result.items.find((it) => it.name === 'A').circuit, items.find((it) => it.name === 'A').circuit, 'the edited item is written by the caller');
  const d = fromJson(result.items.find((it) => it.name === 'D').circuit);
  strictEqual(d.subcircuits.A.columns.length, 2);
  const x = fromJson(result.items.find((it) => it.name === 'X').circuit);
  strictEqual(widthTable(x.subcircuits)('D'), 2);
  conflictFree(x);
  deepStrictEqual(result.parents.map((p) => p.index), [0]);
  conflictFree(fromJson(result.parents[0].json));
  ok(summarize(result.report).startsWith('Adjusted layout'));
  ok(result.report.every((r) => r.document));
});

test('cancel anywhere in the cascade returns null', async () => {
  const { items, parents } = chainFixture();
  let calls = 0;
  const result = await resolveDefinitionChange({ items, parents, name: 'A', circuit: chain(2), choose: (r) => (++calls === 2 ? null : everything('shift')(r)) });
  strictEqual(result, null);
  strictEqual(calls, 2);
});

test('shrinking through resolveDefinitionChange asks nothing and reports no change', async () => {
  const { items, parents } = chainFixture();
  const result = await resolveDefinitionChange({ items, parents, name: 'A', circuit: new Circuit({ numQubits: 1, columns: [] }), choose: never });
  deepStrictEqual(result.report, []);
  strictEqual(summarize(result.report), '');
});

test('dialogRequest names document, scope and instance; chooserFromDialog returns the picks', async () => {
  const request = { document: 'the circuit "Main"', scope: 'Y', instances: [{ id: 'i0', name: 'A', column: 3, rows: [1, 2], expanded: true, conflicts: ['c1'] }] };
  const d = dialogRequest(request);
  ok(d.message.includes('subcircuit "Y"') && d.message.includes('the circuit "Main"'));
  strictEqual(d.items[0].text, '"A" at column 4, rows q1–q2, expanded');
  deepStrictEqual(d.items[0].choices.map((c) => c.id), ['shift', 'remove-blocking', 'remove-instance']);
  strictEqual(d.items[0].value, 'shift');
  strictEqual(d.applyLabel, 'Apply');
  ok(dialogRequest({ ...request, scope: null }).message.includes('In the circuit "Main"'));
  const asked = [];
  const dialog = { ask: (r) => { asked.push(r); return Promise.resolve({ option: 'apply', picks: { i0: 'remove-instance' } }); } };
  deepStrictEqual(await chooserFromDialog(dialog)(request), { i0: 'remove-instance' });
  strictEqual(asked.length, 1);
  strictEqual(await chooserFromDialog({ ask: () => Promise.resolve(null) })(request), null);
});

test('refreshFromLibrary no longer keeps a stale table when the fresh definition grew', () => {
  const doc = withTable(2, [col(box('A', 0, 2, true)), col(), col(), col(X(1))], { A: pair(3) });
  const items = [{ name: 'A', circuit: toJson(pair(4)) }];
  const out = refreshFromLibraryWithReport(doc, items);
  strictEqual(out.circuit.subcircuits.A.columns.length, 4);
  conflictFree(out.circuit);
  ok(out.repairs.length > 0);
  strictEqual(out.removedBoxes, 0);
  strictEqual(refreshFromLibrary(doc, items).subcircuits.A.columns.length, 4);
  const resized = refreshFromLibraryWithReport(doc, [{ name: 'A', circuit: toJson(chain(1)) }]);
  strictEqual(resized.removedBoxes, 1);
  strictEqual(refreshFromLibraryWithReport(doc, [{ name: 'A', circuit: toJson(pair(3)) }]).circuit, doc);
});
