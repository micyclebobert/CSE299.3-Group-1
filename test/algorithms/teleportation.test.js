// test/algorithms/teleportation.test.js
// -----------------------------------------------------------------------------
// Spec Layer 4: quantum teleportation (3 qubits, deferred measurement).
// No dedicated src/algorithms file: the protocol is assembled from H/CNOT/CZ
// columns and verified through the inspector's reduced Bloch vector / purity.
// Row 0 = message, row 1 = Alice's Bell half, row 2 = Bob's Bell half.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import { ok } from 'assert';
import { flattenCircuit, scheduleColumns } from '../../src/circuit/Flatten.js';
import { evaluate } from '../../src/sim/_Evaluator.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { Circuit } from '../../src/circuit/Circuit.js';
import { Bloch } from '../../src/inspector/Bloch.js';
import { Purity } from '../../src/inspector/Purity.js';
import { mulberry32 } from '../helpers/mulberry32.js';

// Seed the GateRegistry so evaluate() can resolve gate IDs.
import '../../src/_main.js';

const TOL = 1e-12;

function col(...gates) {
  return new GateColumn({ gates });
}

function cnot(control, target) {
  return new Gate({ name: 'CNOT', target, controls: [{ row: control, on: true }] });
}

function run(columns) {
  const circuit = new Circuit({ numQubits: 3, columns });
  return evaluate(scheduleColumns(flattenCircuit(circuit)), 3);
}

// Message |psi> = Rz(phi) Ry(theta) |0>, Bloch vector (sin t cos p, sin t sin p, cos t).
function prepare(theta, phi) {
  return [
    col(new Gate({ name: 'Ry', target: 0, thetaRad: theta })),
    col(new Gate({ name: 'Rz', target: 0, thetaRad: phi })),
  ];
}

function protocol() {
  return [
    col(new Gate({ name: 'H', target: 1 })),
    col(cnot(1, 2)),
    col(cnot(0, 1)),
    col(new Gate({ name: 'H', target: 0 })),
    col(cnot(1, 2)),
    col(new Gate({ name: 'CZ', target: 2, controls: [{ row: 0, on: true }] })),
  ];
}

function inspect(state) {
  const trace = { currentState: state };
  return { bloch: new Bloch(trace), purity: new Purity(trace) };
}

function near(a, b, msg) {
  ok(Math.abs(a - b) <= TOL, `${msg}: expected ${a} ~ ${b}`);
}

test('teleportation delivers seeded random states from row 0 to row 2 (Bloch vector, purity)', () => {
  const rng = mulberry32(0xc0ffee);
  for (let trial = 0; trial < 25; trial++) {
    const theta = rng() * Math.PI;
    const phi = (rng() - 0.5) * 4 * Math.PI;
    const expected = {
      x: Math.sin(theta) * Math.cos(phi),
      y: Math.sin(theta) * Math.sin(phi),
      z: Math.cos(theta),
    };
    const input = inspect(run(prepare(theta, phi)));
    const inBloch = input.bloch.vector(0);
    near(inBloch.x, expected.x, 'input x');
    near(inBloch.y, expected.y, 'input y');
    near(inBloch.z, expected.z, 'input z');

    const out = inspect(run([...prepare(theta, phi), ...protocol()]));
    const v = out.bloch.vector(2);
    near(v.x, inBloch.x, `trial ${trial} x`);
    near(v.y, inBloch.y, `trial ${trial} y`);
    near(v.z, inBloch.z, `trial ${trial} z`);
    near(out.purity.gamma(2), 1, `trial ${trial} purity of row 2`);
  }
});

test('after teleportation rows 0 and 1 are left in the pure |+> state (deferred measurement)', () => {
  const out = inspect(run([...prepare(1.234, -0.7), ...protocol()]));
  for (const q of [0, 1]) {
    const v = out.bloch.vector(q);
    near(v.x, 1, `row ${q} x`);
    near(v.y, 0, `row ${q} y`);
    near(v.z, 0, `row ${q} z`);
    near(out.purity.gamma(q), 1, `row ${q} purity`);
  }
});

test('teleportation works for the six Pauli eigenstates', () => {
  const cases = [
    [0, 0, { x: 0, y: 0, z: 1 }],
    [Math.PI, 0, { x: 0, y: 0, z: -1 }],
    [Math.PI / 2, 0, { x: 1, y: 0, z: 0 }],
    [Math.PI / 2, Math.PI, { x: -1, y: 0, z: 0 }],
    [Math.PI / 2, Math.PI / 2, { x: 0, y: 1, z: 0 }],
    [Math.PI / 2, -Math.PI / 2, { x: 0, y: -1, z: 0 }],
  ];
  for (const [theta, phi, want] of cases) {
    const v = inspect(run([...prepare(theta, phi), ...protocol()])).bloch.vector(2);
    near(v.x, want.x, 'x');
    near(v.y, want.y, 'y');
    near(v.z, want.z, 'z');
  }
});

test('without the corrections row 2 is maximally mixed (protocol needs CNOT and CZ)', () => {
  const uncorrected = protocol().slice(0, 4);
  const out = inspect(run([...prepare(0.9, 0.4), ...uncorrected]));
  near(out.purity.gamma(2), 0.5, 'purity without corrections');
});
