// test/cli/cli.test.js
// -----------------------------------------------------------------------------
// Mirrors cli/cli.js 1:1 per CONVENTIONS.md #224
// CLI qubit-cap boundary: 24 allowed, 25 refused.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import { ok, strictEqual } from 'assert';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { isAllowed, HARD_CLI_CAP } from '../../src/sim/_limits.js';

const CLI = fileURLToPath(new URL('../../cli/cli.js', import.meta.url));

function runCli(circuitJson) {
  return new Promise((resolve) => {
    const child = spawn('node', [CLI], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('close', (code) => {
      resolve({ code, stdout, stderr });
    });
    child.stdin.write(circuitJson);
    child.stdin.end();
  });
}

function circuitJson(n) {
  return JSON.stringify({
    format: 'simqc-circuit',
    version: 1,
    bitOrder: 'little-endian',
    numQubits: n,
    columns: [],
  });
}

test('CLI 25-qubit refusal: non-zero exit, empty stdout, cap diagnostic on stderr', async () => {
  const result = await runCli(circuitJson(25));
  strictEqual(result.code, 1);
  strictEqual(result.stdout, '');
  ok(result.stderr.includes('exceeds hard cap'), 'stderr should name the hard cap: ' + result.stderr);
  ok(result.stderr.includes('25'), 'stderr should name the refused count: ' + result.stderr);
});

test('CLI cap guard: 24 qubits passes the guard (no 2^24 amplitude evaluation)', async () => {
  // The cap constants are the single source for the guard...
  strictEqual(HARD_CLI_CAP, 24);
  strictEqual(isAllowed(24), true);
  strictEqual(isAllowed(25), false);
  // ...and the CLI passes a 24-qubit document through the guard. The unknown gate makes it
  // fail on the first instruction, so no 2^24-amplitude simulation or output dump happens
  // (only the state allocation precedes the failure).
  const json = JSON.stringify({
    format: 'simqc-circuit', version: 1, bitOrder: 'little-endian', numQubits: 24,
    columns: [[{ gate: 'NoSuchGate', target: 0 }]],
  });
  const result = await runCli(json);
  strictEqual(result.code, 1);
  strictEqual(result.stdout, '');
  ok(/Unknown gate: NoSuchGate/.test(result.stderr), result.stderr);
  ok(!/hard cap/.test(result.stderr), '24 qubits must not be cap-refused: ' + result.stderr);
});

test('CLI 1-qubit allowed: zero exit, valid JSON output, empty stderr', async () => {
  const result = await runCli(circuitJson(1));
  strictEqual(result.code, 0);
  strictEqual(result.stderr, '');
  const parsed = JSON.parse(result.stdout);
  strictEqual(parsed.qubits, 1);
});

const HEAD = { format: 'simqc-circuit', version: 1, bitOrder: 'little-endian' };

async function assertFailure(input, pattern) {
  const result = await runCli(input);
  ok(result.code !== 0, `expected a non-zero exit for ${String(input).slice(0, 60)}`);
  strictEqual(result.stdout, '', 'stdout must stay empty on failure');
  ok(pattern.test(result.stderr), `stderr ${JSON.stringify(result.stderr.slice(0, 200))} should match ${pattern}`);
}

test('CLI failures: exit non-zero, stdout empty, descriptive stderr', async () => {
  await assertFailure('{not json', /Invalid JSON/);
  await assertFailure('', /empty string/);
  await assertFailure('[]', /must be an object/);
  await assertFailure(JSON.stringify({ ...HEAD, version: 2, numQubits: 1, columns: [] }), /Unsupported 'version'/);
  await assertFailure(JSON.stringify({ ...HEAD, numQubits: 1, columns: [[{ gate: 'Frobnicate', target: 0 }]] }), /Unknown gate: Frobnicate/);
  await assertFailure(JSON.stringify({ ...HEAD, numQubits: 2, columns: [[{ gate: 'H', target: 5 }]] }), /row 5.*only 2 rows/);
  await assertFailure(JSON.stringify({ ...HEAD, numQubits: 2, columns: [[{ gate: 'CNOT', target: 0, controls: [{ row: 0, on: true }] }]] }), /rows must be distinct/);
  await assertFailure(JSON.stringify({ ...HEAD, numQubits: 0, columns: [] }), /'numQubits' must be a positive integer/);
});

test('CLI success: stdout parses to finite amplitudes (no nulls) and stderr is empty', async () => {
  const bell = JSON.stringify({ ...HEAD, numQubits: 2, columns: [[{ gate: 'H', target: 0 }], [{ gate: 'CNOT', target: 1, controls: [{ row: 0, on: true }] }]] });
  const result = await runCli(bell);
  strictEqual(result.code, 0);
  strictEqual(result.stderr, '');
  const parsed = JSON.parse(result.stdout);
  strictEqual(parsed.amplitudes.length, 4);
  for (const amp of parsed.amplitudes) ok(Number.isFinite(amp.re) && Number.isFinite(amp.im));
  ok(Math.abs(parsed.probabilities[0] - 0.5) < 1e-12);
  ok(Math.abs(parsed.probabilities[3] - 0.5) < 1e-12);
});

test('CLI runs a circuit containing a subcircuit box (Bell on rows 1-2)', async () => {
  const json = JSON.stringify({
    format: 'simqc-circuit',
    version: 1,
    bitOrder: 'little-endian',
    numQubits: 3,
    subcircuits: {
      Bell: {
        numQubits: 2,
        columns: [
          [{ gate: 'H', target: 0 }],
          [{ gate: 'CNOT', target: 1, controls: [{ row: 0, on: true }] }],
        ],
      },
    },
    columns: [[{ subcircuit: 'Bell', target: 1, rowSpan: 2 }]],
  });
  const result = await runCli(json);
  strictEqual(result.code, 0, result.stderr);
  const parsed = JSON.parse(result.stdout);
  strictEqual(parsed.qubits, 3);
  // Rows 1 and 2 are bits 1 and 2: |000> and |110> (indices 0 and 6) at 1/2 each.
  ok(Math.abs(parsed.probabilities[0] - 0.5) < 1e-12);
  ok(Math.abs(parsed.probabilities[6] - 0.5) < 1e-12);
});

test('CLI streamed output is valid JSON with the exact JSON.stringify layout', async () => {
  const result = await runCli(circuitJson(3));
  strictEqual(result.code, 0);
  const parsed = JSON.parse(result.stdout);
  strictEqual(result.stdout, JSON.stringify(parsed, null, 2) + '\n');
  strictEqual(parsed.probabilities.length, 8);
  strictEqual(parsed.amplitudes.length, 8);
});
