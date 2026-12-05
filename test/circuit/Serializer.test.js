// Serializer.test.js - Tests for Serializer functions
// Mirrors src/circuit/Serializer.js 1:1 per CONVENTIONS.md #224
import { test } from 'node:test';
import { strictEqual, throws, ok, deepStrictEqual } from 'assert';
import { toJson, fromJson, Serializer, SerializerError } from '../../src/circuit/Serializer.js';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { randomCircuit } from '../helpers/randomCircuit.js';
import { mulberry32 } from '../helpers/mulberry32.js';

test('toJson produces valid JSON string from Circuit', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  const json = toJson(circuit);
  strictEqual(typeof json, 'string');
});

test('toJson produces canonical format with correct headers', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  const json = toJson(circuit);
  const parsed = JSON.parse(json);
  strictEqual(parsed.format, 'simqc-circuit');
  strictEqual(parsed.version, 1);
  strictEqual(parsed.bitOrder, 'little-endian');
  strictEqual(parsed.numQubits, 2);
  strictEqual(Array.isArray(parsed.columns), true);
});

test('toJson pretty-prints with 2-space indent', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  const json = toJson(circuit);
  const lines = json.split('\n');
  strictEqual(lines[1].startsWith('  '), true);
});

test('fromJson parses valid JSON back to Circuit', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  const json = toJson(circuit);
  const parsed = fromJson(json);
  strictEqual(parsed.isEqualTo(circuit), true);
});

test('fromJson throws on non-string input', () => {
  let threw1 = false, threw2 = false;
  try { fromJson(123); } catch (e) { threw1 = e instanceof SerializerError; }
  try { fromJson(null); } catch (e) { threw2 = e instanceof SerializerError; }
  strictEqual(threw1, true);
  strictEqual(threw2, true);
});

test('fromJson throws on empty string', () => {
  let threw = false;
  try { fromJson(''); } catch (e) { threw = e instanceof SerializerError; }
  strictEqual(threw, true);
});

test('fromJson throws on invalid format', () => {
  let threw = false;
  try { fromJson('{"format": "wrong", "version": 1, "bitOrder": "little-endian", "numQubits": 2, "columns": []}'); } catch (e) { threw = e instanceof SerializerError; }
  strictEqual(threw, true);
});

test('fromJson throws on invalid version', () => {
  let threw = false;
  try { fromJson('{"format": "simqc-circuit", "version": 2, "bitOrder": "little-endian", "numQubits": 2, "columns": []}'); } catch (e) { threw = e instanceof SerializerError; }
  strictEqual(threw, true);
});

test('fromJson throws on invalid bitOrder', () => {
  let threw = false;
  try { fromJson('{"format": "simqc-circuit", "version": 1, "bitOrder": "big-endian", "numQubits": 2, "columns": []}'); } catch (e) { threw = e instanceof SerializerError; }
  strictEqual(threw, true);
});

test('fromJson throws on invalid numQubits', () => {
  let threw1 = false, threw2 = false;
  try { fromJson('{"format": "simqc-circuit", "version": 1, "bitOrder": "little-endian", "numQubits": 0, "columns": []}'); } catch (e) { threw1 = e instanceof SerializerError; }
  try { fromJson('{"format": "simqc-circuit", "version": 1, "bitOrder": "little-endian", "numQubits": -1, "columns": []}'); } catch (e) { threw2 = e instanceof SerializerError; }
  strictEqual(threw1, true);
  strictEqual(threw2, true);
});

test('fromJson(toJson(circuit)).isEqualTo(circuit) for simple circuit', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  strictEqual(fromJson(toJson(circuit)).isEqualTo(circuit), true);
});

test('fromJson(toJson(circuit)).isEqualTo(circuit) with CNOT and controls', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  strictEqual(fromJson(toJson(circuit)).isEqualTo(circuit), true);
});

test('fromJson(toJson(circuit)).isEqualTo(circuit) with anti-control', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'X', target: 1, controls: [{ row: 0, on: false }] })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  strictEqual(fromJson(toJson(circuit)).isEqualTo(circuit), true);
});

test('fromJson(toJson(circuit)).isEqualTo(circuit) with multiple columns', () => {
  const col1 = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const col2 = new GateColumn({ gates: [new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] })] });
  const circuit = new Circuit({ numQubits: 2, columns: [col1, col2] });
  strictEqual(fromJson(toJson(circuit)).isEqualTo(circuit), true);
});

test('SerializerError is a proper Error subclass', () => {
  const err = new SerializerError('test error');
  strictEqual(err.name, 'SerializerError');
  strictEqual(err instanceof Error, true);
});

test('fromJson throws on non-integer numQubits (float)', () => {
  let threw = false;
  try { fromJson('{"format": "simqc-circuit", "version": 1, "bitOrder": "little-endian", "numQubits": 2.5, "columns": []}'); } catch (e) { threw = e instanceof SerializerError; }
  strictEqual(threw, true);
});

test('fromJson throws on string numQubits', () => {
  let threw = false;
  try { fromJson('{"format": "simqc-circuit", "version": 1, "bitOrder": "little-endian", "numQubits": "2", "columns": []}'); } catch (e) { threw = e instanceof SerializerError; }
  strictEqual(threw, true);
});

test('fromJson throws on missing columns field', () => {
  let threw = false;
  try { fromJson('{"format": "simqc-circuit", "version": 1, "bitOrder": "little-endian", "numQubits": 2}'); } catch (e) { threw = e instanceof SerializerError; }
  strictEqual(threw, true);
});

test('fromJson throws on gate descriptor with unexpected field', () => {
  let threw = false;
  try { fromJson('{"format": "simqc-circuit", "version": 1, "bitOrder": "little-endian", "numQubits": 2, "columns": [[{ "gate": "H", "target": 0, "extra": true }]]}'); } catch (e) { threw = e instanceof SerializerError; }
  strictEqual(threw, true);
});

test('fromJson throws on columns not an array', () => {
  let threw = false;
  try { fromJson('{"format": "simqc-circuit", "version": 1, "bitOrder": "little-endian", "numQubits": 2, "columns": {}}'); } catch (e) { threw = e instanceof SerializerError; }
  strictEqual(threw, true);
});

test('toJson is deterministic: two calls produce identical string', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  strictEqual(toJson(circuit), toJson(circuit));
});

test('Serializer.toJson and Serializer.fromJson static facade round-trip', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  const json = Serializer.toJson(circuit);
  strictEqual(typeof json, 'string');
  const parsed = Serializer.fromJson(json);
  strictEqual(parsed.isEqualTo(circuit), true);
});

test('Serializer.toJson matches module-level toJson output', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  strictEqual(Serializer.toJson(circuit), toJson(circuit));
});

test('Serializer.fromJson matches module-level fromJson output', () => {
  const column = new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] });
  const circuit = new Circuit({ numQubits: 2, columns: [column] });
  const json = toJson(circuit);
  strictEqual(Serializer.fromJson(json).isEqualTo(circuit), true);
  strictEqual(Serializer.fromJson(json).isEqualTo(fromJson(json)), true);
});
test('fromJson rejects gate names that are not plain identifiers', () => {
  const base = { format: 'simqc-circuit', version: 1, bitOrder: 'little-endian', numQubits: 1 };
  for (const gate of ['<img src=x onerror=alert(1)>', 'H ', 'a-b', '1X', '', 'X'.repeat(33)]) {
    let error = null;
    try { fromJson(JSON.stringify({ ...base, columns: [[{ gate, target: 0 }]] })); } catch (e) { error = e; }
    strictEqual(error instanceof SerializerError, true, `expected ${JSON.stringify(gate)} to be rejected`);
  }
  strictEqual(fromJson(JSON.stringify({ ...base, columns: [[{ gate: 'Rx_2', target: 0, thetaRad: 1 }]] })).columns.length, 1);
});

// ---------------------------------------------------------------------------
// Validation negatives and generated-circuit property round-trips
// ---------------------------------------------------------------------------

const HEAD = { format: 'simqc-circuit', version: 1, bitOrder: 'little-endian' };
const doc = (numQubits, columns, extra = {}) => JSON.stringify({ ...HEAD, numQubits, ...extra, columns });
const rejects = (text, pattern) => throws(() => fromJson(text), (e) => e instanceof SerializerError && pattern.test(e.message));

test('fromJson rejects rows at or past numQubits (target, target2, controls)', () => {
  rejects(doc(2, [[{ gate: 'H', target: 5 }]]), /row 5.*only 2 rows/);
  rejects(doc(2, [[{ gate: 'H', target: 2 }]]), /row 2.*only 2 rows/);
  rejects(doc(2, [[{ gate: 'SWAP', target: 0, target2: 2 }]]), /row 2.*only 2 rows/);
  rejects(doc(2, [[{ gate: 'CNOT', target: 0, controls: [{ row: 7, on: true }] }]]), /row 7.*only 2 rows/);
  strictEqual(fromJson(doc(2, [[{ gate: 'H', target: 1 }]])).columns.length, 1);
});

test('fromJson rejects non-integer rows, duplicate controls and control == target', () => {
  rejects(doc(3, [[{ gate: 'H', target: 0.5 }]]), /invalid 'target'/);
  rejects(doc(3, [[{ gate: 'H', target: 0, controls: [{ row: 1.5, on: true }] }]]), /invalid 'row'/);
  rejects(doc(3, [[{ gate: 'X', target: 0, controls: [{ row: 1, on: true }, { row: 1, on: false }] }]]), /rows must be distinct/);
  rejects(doc(3, [[{ gate: 'X', target: 1, controls: [{ row: 1, on: true }] }]]), /rows must be distinct/);
  rejects(doc(3, [[{ gate: 'SWAP', target: 1, target2: 1 }]]), /distinct rows/);
  rejects(doc(3, [[{ gate: 'SWAP', target: 1, target2: 2, controls: [{ row: 2, on: true }] }]]), /rows must be distinct/);
});

test('fromJson rejects non-finite thetaRad (JSON null and strings) and Gate rejects NaN/Infinity', () => {
  rejects(doc(1, [[{ gate: 'Rx', target: 0, thetaRad: null }]]), /thetaRad/);
  rejects(doc(1, [[{ gate: 'Rx', target: 0, thetaRad: 'NaN' }]]), /thetaRad/);
  for (const bad of [NaN, Infinity, -Infinity]) {
    throws(() => new Gate({ name: 'Rx', target: 0, thetaRad: bad }), /finite number/);
  }
});

test('fromJson rejects invalid JSON, non-object documents and malformed subcircuits tables', () => {
  rejects('{not json', /Invalid JSON/);
  rejects('[]', /must be an object/);
  rejects('42', /must be an object/);
  rejects(doc(1, [], { subcircuits: [] }), /'subcircuits' must be an object/);
  rejects(doc(1, [], { subcircuits: { A: 5 } }), /Definition of subcircuit 'A' must be an object/);
  rejects(doc(1, [], { subcircuits: { A: { numQubits: 0, columns: [] } } }), /invalid 'numQubits'/);
  rejects(doc(1, [], { subcircuits: { A: { numQubits: 1 } } }), /'columns' array/);
});

test('fromJson rejects out-of-range rows inside a subcircuit definition', () => {
  const sub = { A: { numQubits: 1, columns: [[{ gate: 'H', target: 1 }]] } };
  rejects(doc(2, [[{ subcircuit: 'A', target: 0, rowSpan: 1 }]], { subcircuits: sub }), /subcircuit 'A'.*row 1.*only 1 rows/);
});

test('Object.prototype key names are plain subcircuit names, never inherited members', () => {
  for (const name of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
    // Undefined reference must not resolve to an inherited member.
    rejects(doc(1, [[{ subcircuit: name, target: 0, rowSpan: 1 }]]), /undefined subcircuit/);
    const def = { numQubits: 1, columns: [[{ gate: 'H', target: 0 }]] };
    const text = `{"format":"simqc-circuit","version":1,"bitOrder":"little-endian","numQubits":1,"subcircuits":{${JSON.stringify(name)}:${JSON.stringify(def)}},"columns":[[{"subcircuit":${JSON.stringify(name)},"target":0,"rowSpan":1}]]}`;
    const circuit = fromJson(text);
    strictEqual(Object.keys(circuit.subcircuits).join(), name);
    strictEqual(Object.getPrototypeOf(circuit.subcircuits), null);
    strictEqual(fromJson(toJson(circuit)).isEqualTo(circuit), true);
  }
});

test('property: fromJson(toJson(c)) equals c for 400 seeded random circuits', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const circuit = randomCircuit(mulberry32(seed), { subcircuits: seed % 3 === 0 });
    const text = toJson(circuit);
    const back = fromJson(text);
    strictEqual(back.isEqualTo(circuit), true, `seed ${seed} round-trip changed the circuit`);
    strictEqual(toJson(back), text, `seed ${seed} serialization is not canonical`);
  }
});

// ---------------------------------------------------------------------------
// Expanded boxes and legacy layout migration
// ---------------------------------------------------------------------------

const hDefs = (n) => ({ numQubits: 1, columns: Array.from({ length: n }, () => [{ gate: 'H', target: 0 }]) });
const jbox = (name, target, rowSpan, expanded) => ({ subcircuit: name, target, rowSpan, ...(expanded === undefined ? {} : { expanded }) });
const boxIn = (circuit, name) => circuit.columns.flatMap((c) => c.gates).find((g) => g.subcircuit === name);

test('expanded: true round-trips and is omitted when false', () => {
  const expandedDoc = doc(2, [[jbox('W3', 0, 1, true)], [], [], [{ gate: 'X', target: 0 }]], { subcircuits: { W3: hDefs(3) } });
  const c = fromJson(expandedDoc);
  strictEqual(boxIn(c, 'W3').expanded, true);
  const out = JSON.parse(toJson(c));
  strictEqual(out.columns[0][0].expanded, true);
  strictEqual(fromJson(toJson(c)).isEqualTo(c), true);
  strictEqual(toJson(fromJson(toJson(c))), toJson(c));
  const collapsed = fromJson(doc(2, [[jbox('W3', 0, 1, false)]], { subcircuits: { W3: hDefs(3) } }));
  strictEqual(boxIn(collapsed, 'W3').expanded, false);
  ok(!('expanded' in JSON.parse(toJson(collapsed)).columns[0][0]));
  ok(!toJson(collapsed).includes('expanded'));
});

test('fromJson rejects a non-boolean expanded field', () => {
  for (const bad of ['yes', 1, 0, null, {}]) {
    rejects(doc(1, [[jbox('W3', 0, 1, bad)]], { subcircuits: { W3: hDefs(3) } }), /expanded/);
  }
});

test('an expanded box with a conflicting gate is rejected, not migrated', () => {
  const subcircuits = { W3: hDefs(3) };
  rejects(doc(1, [[jbox('W3', 0, 1, true)], [{ gate: 'X', target: 0 }]], { subcircuits }), /layout conflict/);
  rejects(doc(2, [[jbox('W3', 0, 1, true), jbox('W3', 1, 1)]], { subcircuits }), /layout conflict|shared/);
  rejects(doc(2, [[jbox('W3', 0, 1, true)], [jbox('W3', 1, 1)]], { subcircuits }), /layout conflict/);
});

test('a legacy gate beside a wide collapsed box loads as an expanded box with spacer columns', () => {
  const legacy = doc(2, [[jbox('W3', 0, 1), { gate: 'H', target: 1 }], [{ gate: 'CNOT', target: 1, controls: [{ row: 0, on: true }] }]], { subcircuits: { W3: hDefs(3) } });
  const c = fromJson(legacy);
  strictEqual(boxIn(c, 'W3').expanded, true);
  ok(c.columns.length >= 4, 'spacer columns before the CNOT');
  strictEqual(c.columns[1].gates.length, 0);
  strictEqual(c.columns[c.columns.length - 1].gates[0].name, 'CNOT');
  const text = toJson(c);
  strictEqual(toJson(fromJson(text)), text, 'stable after migration');
  strictEqual(fromJson(text).isEqualTo(c), true);
});

test('nested legacy definitions migrate too', () => {
  const subcircuits = {
    W3: hDefs(3),
    Mid: { numQubits: 2, columns: [[jbox('W3', 0, 1), { gate: 'X', target: 1 }]] },
  };
  const c = fromJson(doc(2, [[jbox('Mid', 0, 2)]], { subcircuits }));
  strictEqual(boxIn(c.subcircuits.Mid, 'W3').expanded, true);
  strictEqual(boxIn(c, 'Mid').expanded, false);
  const text = toJson(c);
  strictEqual(toJson(fromJson(text)), text);
  deepStrictEqual(Object.keys(JSON.parse(text).subcircuits).sort(), ['Mid', 'W3']);
});
