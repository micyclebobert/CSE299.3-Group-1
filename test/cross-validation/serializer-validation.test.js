// test/cross-validation/serializer-validation.test.js
// -----------------------------------------------------------------------------
// M3 — Serializer v1 JSON validation (fromJson strict rejection).
//
// Verifies that fromJson throws SerializerError on any deviation from the
// canonical v1 JSON schema:
//   - missing format / version / bitOrder / numQubits / columns
//   - invalid format, version, bitOrder, numQubits
//   - non-array columns
//   - malformed gate / control descriptors and unexpected fields
//   - non-string / empty input
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import { strictEqual, ok, deepEqual, throws } from 'assert';
import { fromJson, toJson, SerializerError } from '../../src/circuit/Serializer.js';
import { Circuit } from '../../src/circuit/Circuit.js';
import { GateColumn } from '../../src/circuit/GateColumn.js';
import { Gate } from '../../src/circuit/GateColumn.js';

const VALID_DOC = {
  format: 'simqc-circuit',
  version: 1,
  bitOrder: 'little-endian',
  numQubits: 2,
  columns: [[{ gate: 'H', target: 0 }]],
};

function validJson(doc = VALID_DOC) {
  return JSON.stringify(doc);
}

test('serializer: fromJson accepts a valid minimal circuit', () => {
  const circuit = fromJson(validJson());
  ok(circuit instanceof Circuit, 'returns a Circuit');
  strictEqual(circuit.numQubits, 2, 'numQubits');
  strictEqual(circuit.columns.length, 1, 'one column');
});

test('serializer: fromJson rejects non-string input', () => {
  throws(() => fromJson(null), SerializerError);
  throws(() => fromJson(undefined), SerializerError);
  throws(() => fromJson(123), SerializerError);
  throws(() => fromJson({}), SerializerError);
  throws(() => fromJson([]), SerializerError);
  throws(() => fromJson(''), SerializerError);
});

test('serializer: fromJson rejects invalid JSON', () => {
  throws(() => fromJson('{not json'), SerializerError);
  throws(() => fromJson(''), SerializerError);
});

test('serializer: fromJson rejects missing format field', () => {
  const doc = { ...VALID_DOC };
  delete doc.format;
  throws(() => fromJson(validJson(doc)), /format/);
});

test('serializer: fromJson rejects invalid format value', () => {
  const doc = { ...VALID_DOC, format: 'other-format' };
  throws(() => fromJson(validJson(doc)), /format/);
});

test('serializer: fromJson rejects missing version field', () => {
  const doc = { ...VALID_DOC };
  delete doc.version;
  throws(() => fromJson(validJson(doc)), /version/);
});

test('serializer: fromJson rejects invalid version value', () => {
  const doc = { ...VALID_DOC, version: 2 };
  throws(() => fromJson(validJson(doc)), /version/);
  const doc2 = { ...VALID_DOC, version: '1' };
  throws(() => fromJson(validJson(doc2)), /version/);
});

test('serializer: fromJson rejects missing bitOrder field', () => {
  const doc = { ...VALID_DOC };
  delete doc.bitOrder;
  throws(() => fromJson(validJson(doc)), /bitOrder/);
});

test('serializer: fromJson rejects invalid bitOrder value', () => {
  const doc = { ...VALID_DOC, bitOrder: 'big-endian' };
  throws(() => fromJson(validJson(doc)), /bitOrder/);
});

test('serializer: fromJson rejects missing numQubits field', () => {
  const doc = { ...VALID_DOC };
  delete doc.numQubits;
  throws(() => fromJson(validJson(doc)), /numQubits/);
});

test('serializer: fromJson rejects non-integer numQubits', () => {
  const doc = { ...VALID_DOC, numQubits: 2.5 };
  throws(() => fromJson(validJson(doc)), /numQubits/);
  const doc2 = { ...VALID_DOC, numQubits: 0 };
  throws(() => fromJson(validJson(doc2)), /numQubits/);
  const doc3 = { ...VALID_DOC, numQubits: -1 };
  throws(() => fromJson(validJson(doc3)), /numQubits/);
});

test('serializer: fromJson rejects missing columns field', () => {
  const doc = { ...VALID_DOC };
  delete doc.columns;
  throws(() => fromJson(validJson(doc)), /columns/);
});

test('serializer: fromJson rejects non-array columns', () => {
  const doc = { ...VALID_DOC, columns: null };
  throws(() => fromJson(validJson(doc)), /columns/);
  const doc2 = { ...VALID_DOC, columns: {} };
  throws(() => fromJson(validJson(doc2)), /columns/);
  const doc3 = { ...VALID_DOC, columns: 'not array' };
  throws(() => fromJson(validJson(doc3)), /columns/);
});

test('serializer: fromJson rejects unexpected field in gate descriptor', () => {
  const doc = {
    ...VALID_DOC,
    columns: [[{ gate: 'H', target: 0, bogus: true }]],
  };
  throws(() => fromJson(validJson(doc)), /unexpected field/);
});

test('serializer: fromJson rejects gate descriptor missing gate field', () => {
  const doc = {
    ...VALID_DOC,
    columns: [[{ target: 0 }]],
  };
  throws(() => fromJson(validJson(doc)), /gate/);
});

test('serializer: fromJson rejects gate descriptor missing target field', () => {
  const doc = {
    ...VALID_DOC,
    columns: [[{ gate: 'H' }]],
  };
  throws(() => fromJson(validJson(doc)), /target/);
});

test('serializer: fromJson rejects non-string gate name', () => {
  const doc = {
    ...VALID_DOC,
    columns: [[{ gate: 123, target: 0 }]],
  };
  throws(() => fromJson(validJson(doc)), /gate/);
});

test('serializer: fromJson rejects invalid target (negative)', () => {
  const doc = {
    ...VALID_DOC,
    columns: [[{ gate: 'H', target: -1 }]],
  };
  throws(() => fromJson(validJson(doc)), /target/);
});

test('serializer: fromJson rejects invalid target (non-integer)', () => {
  const doc = {
    ...VALID_DOC,
    columns: [[{ gate: 'H', target: 0.5 }]],
  };
  throws(() => fromJson(validJson(doc)), /target/);
});

test('serializer: fromJson rejects invalid target2', () => {
  const doc = {
    ...VALID_DOC,
    columns: [[{ gate: 'SWAP', target: 0, target2: -1 }]],
  };
  throws(() => fromJson(validJson(doc)), /target2/);
});

test('serializer: fromJson rejects invalid thetaRad', () => {
  const doc = {
    ...VALID_DOC,
    columns: [[{ gate: 'Rx', target: 0, thetaRad: 'not-a-number' }]],
  };
  throws(() => fromJson(validJson(doc)), /thetaRad/);
});

test('serializer: fromJson rejects non-array controls', () => {
  const doc = {
    ...VALID_DOC,
    columns: [[{ gate: 'CNOT', target: 1, controls: { row: 0, on: true } }]],
  };
  throws(() => fromJson(validJson(doc)), /controls/);
});

test('serializer: fromJson rejects control missing row', () => {
  const doc = {
    ...VALID_DOC,
    columns: [[{ gate: 'CNOT', target: 1, controls: [{ on: true }] }]],
  };
  throws(() => fromJson(validJson(doc)), /row/);
});

test('serializer: fromJson rejects control missing on', () => {
  const doc = {
    ...VALID_DOC,
    columns: [[{ gate: 'CNOT', target: 1, controls: [{ row: 0 }] }]],
  };
  throws(() => fromJson(validJson(doc)), /on/);
});

test('serializer: fromJson rejects invalid control row', () => {
  const doc = {
    ...VALID_DOC,
    columns: [[{ gate: 'CNOT', target: 1, controls: [{ row: -1, on: true }] }]],
  };
  throws(() => fromJson(validJson(doc)), /row/);
});

test('serializer: fromJson rejects invalid control on', () => {
  const doc = {
    ...VALID_DOC,
    columns: [[{ gate: 'CNOT', target: 1, controls: [{ row: 0, on: 1 }] }]],
  };
  throws(() => fromJson(validJson(doc)), /on/);
});

test('serializer: fromJson rejects unexpected field in control descriptor', () => {
  const doc = {
    ...VALID_DOC,
    columns: [[{ gate: 'CNOT', target: 1, controls: [{ row: 0, on: true, extra: 1 }] }]],
  };
  throws(() => fromJson(validJson(doc)), /unexpected field/);
});

test('serializer: fromJson rejects non-object top-level value', () => {
  throws(() => fromJson(JSON.stringify([1, 2, 3])), SerializerError);
  throws(() => fromJson(JSON.stringify('string')), SerializerError);
  throws(() => fromJson(JSON.stringify(42)), SerializerError);
});

test('serializer: fromJson accepts empty columns array', () => {
  const doc = { ...VALID_DOC, columns: [] };
  const circuit = fromJson(validJson(doc));
  strictEqual(circuit.columns.length, 0, 'zero columns accepted');
});

test('serializer: round-trip of valid circuit still works', () => {
  const circuit = new Circuit({
    numQubits: 2,
    columns: [
      new GateColumn({
        gates: [new Gate({ name: 'H', target: 0 })],
      }),
      new GateColumn({
        gates: [
          new Gate({
            name: 'CNOT',
            target: 1,
            controls: [{ row: 0, on: true }],
          }),
        ],
      }),
    ],
  });
  const json = toJson(circuit);
  const parsed = fromJson(json);
  ok(parsed.isEqualTo(circuit), 'valid circuit round-trip isEqualTo');
});
