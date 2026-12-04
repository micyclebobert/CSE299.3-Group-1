// =============================================================================
// test/cross-validation/ai-builder-differential.test.js
// -----------------------------------------------------------------------------
// P3 #11 — Differential / cross-validation testing for AI-generated circuits.
//
// Extends the CLI differential pipe (harnessHelpers.runCli) to circuits
// produced by src/ai/AIBuilder.js. Mocks Ollama so no network/LLM is required,
// then compares the SimQC state vector (via the headless CLI stdin→stdout pipe)
// against the naive O(4^n) Matrix reference (test/helpers/naiveReference.js).
//
// Runs in bare Node.js; no Python/Qiskit dependency.
// =============================================================================

import { test, afterEach } from 'node:test';
import { strictEqual, ok } from 'assert';
import { runCli } from './harnessHelpers.js';
import { AIBuilder } from '../../src/ai/AIBuilder.js';
import { Serializer } from '../../src/circuit/Serializer.js';
import { flattenCircuit } from '../../src/circuit/Flatten.js';
import { simulateReference } from '../../test/helpers/naiveReference.js';
// Seed the GateRegistry (cli/cli.js is the sole importer of gates/; the
// spawned CLI seeds it itself, but evaluate() here needs it too).
import '../../src/_main.js';

const realFetch = globalThis.fetch;

function mockFetch(responseOrError) {
  let callArgs = null;
  const fakeFetch = async (input, init) => {
    callArgs = { input, init };
    if (typeof input === 'string' && input.includes('/api/tags')) {
      return new Response(JSON.stringify({ models: [{ name: 'qwen2.5:3b' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (responseOrError instanceof Error) throw responseOrError;
    const response = typeof responseOrError === 'function' ? responseOrError() : responseOrError;
    return response;
  };
  fakeFetch.callArgs = () => callArgs;
  globalThis.fetch = fakeFetch;
  return fakeFetch;
}

function okResponse(content) {
  return () =>
    new Response(JSON.stringify({ message: { content } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
}

const bellJson = {
  format: 'simqc-circuit',
  version: 1,
  bitOrder: 'little-endian',
  numQubits: 2,
  columns: [
    [{ gate: 'H', target: 0 }],
    [{ gate: 'CNOT', target: 1, controls: [{ row: 0, on: true }] }],
  ],
};

const ghzJson = {
  format: 'simqc-circuit',
  version: 1,
  bitOrder: 'little-endian',
  numQubits: 3,
  columns: [
    [{ gate: 'H', target: 0 }],
    [{ gate: 'CNOT', target: 1, controls: [{ row: 0, on: true }] }],
    [{ gate: 'CNOT', target: 2, controls: [{ row: 0, on: true }] }],
  ],
};

function initialState(n) {
  const size = 1 << n;
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  re[0] = 1.0;
  return { re, im };
}

function compareAmplitudes(cliOut, ref, n, tolerance, label) {
  const size = 1 << n;
  strictEqual(cliOut.qubits, n, `${label}: qubit count`);
  strictEqual(cliOut.amplitudes.length, size, `${label}: amplitudes length`);
  strictEqual(ref.re.length, size, `${label}: reference length`);
  for (let i = 0; i < size; i += 1) {
    ok(
      Math.abs(cliOut.amplitudes[i].re - ref.re[i]) < tolerance,
      `${label}: amplitude[${i}] re mismatch: cli=${cliOut.amplitudes[i].re} ref=${ref.re[i]}`,
    );
    ok(
      Math.abs(cliOut.amplitudes[i].im - ref.im[i]) < tolerance,
      `${label}: amplitude[${i}] im mismatch: cli=${cliOut.amplitudes[i].im} ref=${ref.im[i]}`,
    );
  }
}

async function buildAndCompare(name, modelJson, numQubits, tolerance) {
  mockFetch(okResponse(JSON.stringify(modelJson)));
  const result = await AIBuilder.build(name, numQubits);
  strictEqual(result.ok, true, `AIBuilder.build failed: ${result.error}`);
  strictEqual(result.circuit.numQubits, numQubits);

  // Exercise the CLI differential pipe on the AIBuilder output circuit.
  const circuitJson = Serializer.toJson(result.circuit);
  const cliOut = await runCli(circuitJson);

  // Naive O(4^n) matrix reference over the same flattened instructions.
  const instructions = flattenCircuit(result.circuit);
  const { re, im } = initialState(numQubits);
  const ref = simulateReference(instructions, numQubits, re, im);

  compareAmplitudes(cliOut, ref, numQubits, tolerance, name);
}

test('ai-builder differential: Bell state (n=2) matches naive reference via CLI pipe', async () => {
  await buildAndCompare('Bell state n=2', bellJson, 2, 1e-12);
});

test('ai-builder differential: GHZ state (n=3) matches naive reference via CLI pipe', async () => {
  await buildAndCompare('GHZ state n=3', ghzJson, 3, 1e-12);
});

afterEach(() => {
  globalThis.fetch = realFetch;
});
