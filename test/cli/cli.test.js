// test/cli/cli.test.js
// -----------------------------------------------------------------------------
// Mirrors cli/cli.js 1:1 per CONVENTIONS.md #224
// CLI qubit-cap boundary: 24 allowed, 25 refused.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import { ok, strictEqual } from 'assert';
import { spawn } from 'child_process';

const CLI = `${process.cwd()}/cli/cli.js`;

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

test('CLI 24-qubit allowed: not refused by the cap guard', async () => {
  const result = await runCli(circuitJson(24));
  // 24 qubits is at the hard cap: the cap guard must not refuse it.
  // (Full 2^24 evaluation may hit the output-envelope limit tracked by B-07,
  //  but that is distinct from cap refusal.)
  ok(!result.stderr.includes('exceeds hard cap'), '24 qubits must not be cap-refused: ' + result.stderr);
  ok(!result.stderr.includes('Refusing to allocate'), '24 qubits must not be refused: ' + result.stderr);
});

test('CLI 1-qubit allowed: zero exit, valid JSON output', async () => {
  const result = await runCli(circuitJson(1));
  strictEqual(result.code, 0);
  const parsed = JSON.parse(result.stdout);
  strictEqual(parsed.qubits, 1);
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
