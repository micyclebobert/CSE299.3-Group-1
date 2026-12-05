import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok, throws } from 'assert';
import { toJson, fromJson } from '../../src/circuit/Serializer.js';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { CATEGORY_SUBCIRCUITS } from '../../src/editor/gateCatalog.js';
import {
  hasGates, libraryEntry, isUserEntryName, userEntryLabel,
  referencesTo, rowCountChange, removeReferences, dependencyClosure, blockedWhileEditing, refreshFromLibrary,
  isValidItem, filterValidItems, mergeImported, normalizeName, withItem, withoutItem, parseLibrary, serializeLibrary, subcircuitLibrary, USER_ENTRY_PREFIX,
} from '../../src/editor/subcircuitLibrary.js';

function sample() {
  return new Circuit({
    numQubits: 4,
    columns: [
      new GateColumn({ gates: [] }),
      new GateColumn({ gates: [new Gate({ name: 'H', target: 1 })] }),
      new GateColumn({ gates: [] }),
      new GateColumn({ gates: [new Gate({ name: 'CNOT', target: 2, controls: [{ row: 1, on: true }] })] }),
      new GateColumn({ gates: [new Gate({ name: 'Rx', target: 3, thetaRad: 0.5 })] }),
    ],
  });
}

test('hasGates distinguishes empty circuits', () => {
  ok(hasGates(sample()));
  ok(!hasGates(new Circuit({ numQubits: 2, columns: [new GateColumn({ gates: [] })] })));
  ok(!hasGates(null));
});

test('libraryEntry builds a prefixed user subcircuit palette entry', () => {
  const entry = libraryEntry('My Oracle', sample());
  strictEqual(entry.name, USER_ENTRY_PREFIX + 'My Oracle');
  strictEqual(entry.label, 'My Oracle');
  strictEqual(entry.category, CATEGORY_SUBCIRCUITS);
  strictEqual(entry.subcircuit, true);
  strictEqual(entry.user, true);
  strictEqual(entry.arity, 4);
  strictEqual(entry.rowSpan, 4);
  strictEqual(entry.subcircuitName, 'My Oracle');
  strictEqual(entry.circuit.numQubits, 4);
  ok(Object.isFrozen(entry));
});

test('user entry name helpers round-trip', () => {
  ok(isUserEntryName(USER_ENTRY_PREFIX + 'A'));
  ok(!isUserEntryName('Bell'));
  ok(!isUserEntryName(undefined));
  strictEqual(userEntryLabel(USER_ENTRY_PREFIX + 'A b'), 'A b');
  strictEqual(userEntryLabel('Bell'), 'Bell');
});

test('normalizeName trims and collapses whitespace', () => {
  strictEqual(normalizeName('  a   b  '), 'a b');
  strictEqual(normalizeName(42), '');
});

test('withItem replaces same-name items and sorts; withoutItem removes', () => {
  const a = withItem([], 'b', '{"x":1}');
  const b = withItem(a, 'a', '{"x":2}');
  const c = withItem(b, 'b', '{"x":3}');
  deepStrictEqual(c.map((it) => it.name), ['a', 'b']);
  strictEqual(c[1].circuit, '{"x":3}');
  deepStrictEqual(withoutItem(c, 'a').map((it) => it.name), ['b']);
  strictEqual(a.length, 1);
});

test('parseLibrary accepts arrays, exported objects, and empty input', () => {
  deepStrictEqual(parseLibrary(null), []);
  deepStrictEqual(parseLibrary('[{"name":" A ","circuit":"{}"}]'), [{ name: 'A', circuit: '{}' }]);
  deepStrictEqual(parseLibrary({ items: [{ name: 'B', circuit: { numQubits: 1 } }, { name: '' }] }), [{ name: 'B', circuit: '{"numQubits":1}' }]);
  throws(() => parseLibrary('{"nope":1}'));
});

test('serializeLibrary round-trips through parseLibrary', () => {
  const items = [{ name: 'A', circuit: toJson(new Circuit({ numQubits: 2, columns: [] })) }];
  const text = serializeLibrary(items);
  strictEqual(JSON.parse(text).format, 'simqc-subcircuit-library');
  deepStrictEqual(parseLibrary(text).map((it) => [it.name, JSON.parse(it.circuit)]), items.map((it) => [it.name, JSON.parse(it.circuit)]));
});

test('subcircuitLibrary exposes the helpers', () => {
  const lib = subcircuitLibrary();
  strictEqual(lib.libraryEntry, libraryEntry);
  strictEqual(lib.parseLibrary, parseLibrary);
});

const box = (name, target, rowSpan) => new Gate({ subcircuit: name, target, rowSpan });
const col = (...gates) => new GateColumn({ gates });

// Library: Oracle (3 rows) <- Grover3 (uses Oracle) <- Top (uses Grover3, so Oracle at depth 2).
function library() {
  const oracle = new Circuit({ numQubits: 3, columns: [col(new Gate({ name: 'CZ', target: 2, controls: [{ row: 0, on: true }] }))] });
  const grover3 = new Circuit({ numQubits: 3, columns: [col(box('Oracle', 0, 3))], subcircuits: { Oracle: oracle } });
  const top = new Circuit({ numQubits: 3, columns: [col(box('Grover3', 0, 3))], subcircuits: { Grover3: grover3, Oracle: oracle } });
  const demo = new Circuit({ numQubits: 4, columns: [col(box('Oracle', 1, 3))], subcircuits: { Oracle: oracle } });
  return [
    { name: 'Oracle', circuit: toJson(oracle) },
    { name: 'Grover3', circuit: toJson(grover3) },
    { name: 'Top', circuit: toJson(top) },
    { name: 'Demo', circuit: toJson(demo) },
  ];
}

test('referencesTo lists direct users only', () => {
  deepStrictEqual(referencesTo(library(), 'Oracle'), ['Demo', 'Grover3']);
  deepStrictEqual(referencesTo(library(), 'Grover3'), ['Top']);
  deepStrictEqual(referencesTo(library(), 'Top'), []);
});

test('dependencyClosure includes nested definitions', () => {
  deepStrictEqual(dependencyClosure(library(), 'Top'), ['Grover3', 'Oracle']);
  deepStrictEqual(dependencyClosure(library(), 'Oracle'), []);
  deepStrictEqual(dependencyClosure(library(), 'Missing'), []);
});

test('rowCountChange names direct users only when the row count differs', () => {
  const items = library();
  const same = rowCountChange(items, 'Oracle', 3);
  strictEqual(same.changed, false);
  deepStrictEqual(same.users, []);
  const diff = rowCountChange(items, 'Oracle', 4);
  strictEqual(diff.changed, true);
  strictEqual(diff.from, 3);
  strictEqual(diff.to, 4);
  deepStrictEqual(diff.users, ['Demo', 'Grover3']);
  strictEqual(rowCountChange(items, 'Fresh', 5).changed, false);
});

test('removeReferences strips boxes and definitions from users and leaves others alone', () => {
  const items = library();
  const next = removeReferences(items, 'Oracle');
  const grover3 = fromJson(next.find((it) => it.name === 'Grover3').circuit);
  strictEqual(grover3.columns[0].gates.length, 0);
  strictEqual(grover3.subcircuits.Oracle, undefined);
  const top = fromJson(next.find((it) => it.name === 'Top').circuit);
  strictEqual(top.subcircuits.Oracle, undefined);
  strictEqual(top.subcircuits.Grover3.columns[0].gates.length, 0);
  strictEqual(next.find((it) => it.name === 'Oracle').circuit, items[0].circuit);
  strictEqual(items.find((it) => it.name === 'Demo').circuit.includes('Oracle'), true, 'input is not mutated');
});

test('blockedWhileEditing greys out the edited item and anything containing it', () => {
  deepStrictEqual(blockedWhileEditing(library(), 'Oracle').sort(), ['Demo', 'Grover3', 'Oracle', 'Top']);
  deepStrictEqual(blockedWhileEditing(library(), 'Grover3').sort(), ['Grover3', 'Top']);
  deepStrictEqual(blockedWhileEditing(library(), null), []);
});

test('refreshFromLibrary updates embedded definitions that kept their row count', () => {
  const items = library();
  const demo = fromJson(items.find((it) => it.name === 'Demo').circuit);
  const edited = new Circuit({ numQubits: 3, columns: [col(new Gate({ name: 'X', target: 1 }))] });
  const updated = withItem(items, 'Oracle', toJson(edited));
  const refreshed = refreshFromLibrary(demo, updated);
  ok(refreshed.subcircuits.Oracle.isEqualTo(edited));
  strictEqual(refreshFromLibrary(demo, items), demo);
  const resized = withItem(items, 'Oracle', toJson(new Circuit({ numQubits: 4, columns: [col(new Gate({ name: 'X', target: 0 }))] })));
  const gone = refreshFromLibrary(demo, resized);
  strictEqual(gone.subcircuits.Oracle, undefined, 'row count mismatch drops the stale definition');
  ok(!gone.columns.some((c) => c.gates.some((g) => g.subcircuit === 'Oracle')), 'and every box of it');
});

const goodJson = () => toJson(new Circuit({ numQubits: 1, columns: [] }));

test('filterValidItems and isValidItem drop unparseable circuits', () => {
  const items = [{ name: 'g', circuit: goodJson() }, { name: 'b1', circuit: 'not json' }, { name: 'b2', circuit: '{"foo":1}' }];
  strictEqual(isValidItem(items[0]), true);
  strictEqual(isValidItem(items[1]), false);
  deepStrictEqual(filterValidItems(items).map((it) => it.name), ['g']);
});

test('mergeImported counts results and never replaces with an invalid item', () => {
  const existing = [{ name: 'a', circuit: goodJson() }];
  const r = mergeImported(existing, [{ name: 'a', circuit: 'nope' }, { name: 'z', circuit: goodJson() }, { name: 'a2', circuit: goodJson() }, { name: 'a', circuit: goodJson() }]);
  strictEqual(r.imported, 3);
  strictEqual(r.skipped, 1);
  strictEqual(r.replaced, 1);
  deepStrictEqual(r.items.map((it) => it.name), ['a', 'a2', 'z']);
  strictEqual(r.items.find((it) => it.name === 'a').circuit, goodJson());
});

test('serializeLibrary skips items whose circuit cannot be parsed', () => {
  const text = serializeLibrary([{ name: 'bad', circuit: 'not json' }, { name: 'ok', circuit: goodJson() }]);
  deepStrictEqual(JSON.parse(text).items.map((it) => it.name), ['ok']);
});

test('refreshFromLibrary removes boxes whose definition changed row count; boxCount counts them', async () => {
  const { refreshFromLibrary, boxCount } = await import('../../src/editor/subcircuitLibrary.js');
  const h = (n) => new Circuit({ numQubits: n, columns: [new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] })] });
  const circuit = new Circuit({ numQubits: 3, columns: [new GateColumn({ gates: [new Gate({ subcircuit: 'S', target: 0, rowSpan: 2 })] })], subcircuits: { S: h(2) } });
  strictEqual(boxCount(circuit), 1);
  const out = refreshFromLibrary(circuit, [{ name: 'S', circuit: toJson(h(3)) }]);
  strictEqual(boxCount(out), 0);
  strictEqual(Object.keys(out.subcircuits).length, 0);
  strictEqual(refreshFromLibrary(circuit, [{ name: 'S', circuit: toJson(h(2)) }]), circuit);
});
