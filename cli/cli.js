// =============================================================================
// cli/cli.js
// -----------------------------------------------------------------------------
// Bare Node.js CLI runner (headless).
//
//   cat test/fixtures/bell_state.json | node cli/cli.js
//
// Reads canonical v1 circuit JSON from process.stdin, parses it, runs the
// simulation, and writes deterministic JSON state-vector output to
// process.stdout. All diagnostics/warnings go to process.stderr so stdout
// stays valid JSON.
//
// Zero-DOM guardrail: every module in the import graph is DOM-free, so this
// runs cleanly in bare Node and crashes immediately if any module imports
// window or document.
//
// Location: cli/ (per FOLDER_STRUCTURE Group 7), not src/.
// =============================================================================

import { fromJson } from '../src/circuit/Serializer.js';
import { flattenCircuit, scheduleColumns } from '../src/circuit/Flatten.js';
import { evaluate } from '../src/sim/_Evaluator.js';
import { isAllowed, HARD_CLI_CAP } from '../src/sim/_limits.js';

// Seed the GateRegistry (_main.js is the sole importer of gates/).
import '../src/_main.js';

/** Collect all of stdin as a single UTF-8 string. */
function readStdin() {
  return new Promise((resolve, reject) => {
    const chunks = [];
    process.stdin.on('data', (chunk) => chunks.push(chunk));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    process.stdin.on('error', (err) => reject(err));
  });
}

/** Write a string to a stream, awaiting 'drain' when the buffer is full. */
function writeChunk(stream, text) {
  if (stream.write(text)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onDrain = () => { stream.off('error', onError); resolve(); };
    const onError = (err) => { stream.off('drain', onDrain); reject(err); };
    stream.once('drain', onDrain);
    stream.once('error', onError);
  });
}

const CHUNK_BYTES = 1 << 20;

/**
 * Stream the output document to `out` as JSON byte-identical to
 * JSON.stringify({ qubits, probabilities, amplitudes }, null, 2) + '\n',
 * without building the whole document (n = 24 would exceed the string limit).
 */
async function writeOutput(state, out) {
  const size = state.size();
  let buf = `{\n  "qubits": ${JSON.stringify(state.numQubits())},\n  "probabilities": [\n`;
  const flush = async (force) => {
    if (force || buf.length >= CHUNK_BYTES) {
      const text = buf;
      buf = '';
      await writeChunk(out, text);
    }
  };
  for (let i = 0; i < size; i++) {
    buf += `    ${JSON.stringify(state.probability(i))}${i < size - 1 ? ',' : ''}\n`;
    await flush(false);
  }
  buf += '  ],\n  "amplitudes": [\n';
  for (let i = 0; i < size; i++) {
    buf += `    {\n      "re": ${JSON.stringify(state.getRe(i))},\n      "im": ${JSON.stringify(state.getIm(i))}\n    }${i < size - 1 ? ',' : ''}\n`;
    await flush(false);
  }
  buf += '  ]\n}\n';
  await flush(true);
}

async function main() {
  let input;
  try {
    input = await readStdin();
  } catch (err) {
    process.stderr.write(`cli: failed to read stdin: ${err.stack || err.message}\n`);
    process.exit(1);
    return;
  }

  let state;
  try {
    const circuit = fromJson(input);
    const n = circuit.numQubits;
    // fromJson already guarantees a positive integer; only the cap remains.
    if (!isAllowed(n)) {
      process.stderr.write(`cli: qubit count ${n} exceeds hard cap ${HARD_CLI_CAP}. Refusing to allocate state. No stdout produced.\n`);
      process.exit(1);
      return;
    }
    const instructions = flattenCircuit(circuit);
    const schedule = scheduleColumns(instructions);
    state = evaluate(schedule, n);
  } catch (err) {
    process.stderr.write(`cli: ${err.stack || err.message}\n`);
    process.exit(1);
    return;
  }

  try {
    await writeOutput(state, process.stdout);
  } catch (err) {
    process.stderr.write(`cli: failed to write output: ${err.stack || err.message}\n`);
    process.exit(1);
  }
}

main().catch((err) => {
  process.stderr.write(`cli: ${err && (err.stack || err.message)}\n`);
  process.exit(1);
});
