import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok, throws } from 'assert';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { CATEGORY_SUBCIRCUITS } from '../../src/editor/gatePalette.js';
import {
  circuitToDefinition, definitionArity, hasGates, libraryEntry, isUserEntryName, userEntryLabel,
  normalizeName, withItem, withoutItem, parseLibrary, serializeLibrary, subcircuitLibrary, USER_ENTRY_PREFIX,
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

test('circuitToDefinition drops empty columns and shifts the top used row to 0', () => {
  deepStrictEqual(circuitToDefinition(sample()), [
    { name: 'H', target: 0, controls: [], column: 0 },
    { name: 'CNOT', target: 1, controls: [{ row: 0, on: true }], column: 1 },
    { name: 'Rx', target: 2, controls: [], column: 2, thetaRad: 0.5 },
  ]);
});

test('circuitToDefinition keeps target2 and shifts it', () => {
  const c = new Circuit({ numQubits: 3, columns: [new GateColumn({ gates: [new Gate({ name: 'SWAP', target: 1, target2: 2 })] })] });
  deepStrictEqual(circuitToDefinition(c), [{ name: 'SWAP', target: 0, controls: [], column: 0, target2: 1 }]);
});

test('definitionArity spans the highest used row', () => {
  strictEqual(definitionArity(circuitToDefinition(sample())), 3);
  strictEqual(definitionArity([]), 0);
});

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
  strictEqual(entry.arity, 3);
  strictEqual(entry.definition.length, 3);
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
  const items = [{ name: 'A', circuit: '{"numQubits":2}' }];
  const text = serializeLibrary(items);
  strictEqual(JSON.parse(text).format, 'simqc-subcircuit-library');
  deepStrictEqual(parseLibrary(text), items);
});

test('subcircuitLibrary exposes the helpers', () => {
  const lib = subcircuitLibrary();
  strictEqual(lib.libraryEntry, libraryEntry);
  strictEqual(lib.parseLibrary, parseLibrary);
});
