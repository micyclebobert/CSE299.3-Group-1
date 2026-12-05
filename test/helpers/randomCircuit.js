// Seeded random valid Circuit generator shared by tests. Pass an rng from
// mulberry32(seed); the same seed and opts always produce the same circuit.
import { Circuit } from '../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../src/circuit/GateColumn.js';
import { migrateLegacyLayout } from '../../src/circuit/_layoutRepair.js';

const FIXED = ['I', 'H', 'X', 'Y', 'Z', 'S', 'T'];
const ROTATIONS = ['Rx', 'Ry', 'Rz'];

const pick = (rng, list) => list[Math.floor(rng() * list.length)];

// Remove and return `count` distinct rows chosen at random from `free`.
function takeRows(rng, free, count) {
  if (free.length < count) return null;
  const rows = [];
  for (let i = 0; i < count; i++) rows.push(free.splice(Math.floor(rng() * free.length), 1)[0]);
  return rows;
}

function makeGate(rng, free, boxes) {
  const kinds = ['single', 'rotation', 'controlled', 'cnot', 'cz', 'swap', 'toffoli'];
  if (boxes.length > 0) kinds.push('box', 'box');
  const kind = pick(rng, kinds);
  if (kind === 'box') {
    const [name, def] = pick(rng, boxes);
    if (free.length < def.numQubits) return null;
    const start = Math.floor(rng() * (free.length - def.numQubits + 1));
    const run = free.slice(start, start + def.numQubits);
    const contiguous = run.every((row, i) => i === 0 || row === run[i - 1] + 1);
    if (!contiguous) return null;
    free.splice(start, def.numQubits);
    return new Gate({ subcircuit: name, target: run[0], rowSpan: def.numQubits });
  }
  const need = { single: 1, rotation: 1, controlled: 3, cnot: 2, cz: 2, swap: 2, toffoli: 3 }[kind];
  const rows = takeRows(rng, free, kind === 'controlled' ? 1 + Math.floor(rng() * 3) : need);
  if (rows === null) return null;
  const [target, a, b] = rows;
  if (kind === 'single') return new Gate({ name: pick(rng, FIXED), target });
  if (kind === 'rotation') {
    return new Gate({ name: pick(rng, ROTATIONS), target, thetaRad: (rng() * 2 - 1) * 4 * Math.PI });
  }
  if (kind === 'controlled') {
    const name = pick(rng, [...FIXED, ...ROTATIONS]);
    const controls = rows.slice(1).map((row) => ({ row, on: rng() < 0.5 }));
    const thetaRad = ROTATIONS.includes(name) ? (rng() * 2 - 1) * 4 * Math.PI : undefined;
    return new Gate({ name, target, controls, thetaRad });
  }
  if (kind === 'cnot') return new Gate({ name: 'CNOT', target, controls: [{ row: a, on: true }] });
  if (kind === 'cz') return new Gate({ name: 'CZ', target, controls: [{ row: a, on: true }] });
  if (kind === 'swap') return new Gate({ name: 'SWAP', target, target2: a });
  return new Gate({ name: 'Toffoli', target, controls: [{ row: a, on: true }, { row: b, on: true }] });
}

function makeColumns(rng, numQubits, count, maxPerColumn, boxes) {
  const columns = [];
  for (let c = 0; c < count; c++) {
    const free = Array.from({ length: numQubits }, (_, row) => row);
    const gates = [];
    const attempts = 1 + Math.floor(rng() * maxPerColumn);
    for (let k = 0; k < attempts; k++) {
      const gate = makeGate(rng, free, boxes);
      if (gate !== null) gates.push(gate);
    }
    columns.push(new GateColumn({ gates }));
  }
  return columns;
}

/**
 * opts: numQubits (default 1-5 random), columns (default 1-8 random),
 * maxPerColumn (default 3), subcircuits (default false: add boxes when true).
 */
export function randomCircuit(rng, opts = {}) {
  const numQubits = opts.numQubits ?? 1 + Math.floor(rng() * 5);
  const count = opts.columns ?? 1 + Math.floor(rng() * 8);
  const maxPerColumn = opts.maxPerColumn ?? 3;
  const boxes = [];
  const table = {};
  if (opts.subcircuits) {
    const defs = 1 + Math.floor(rng() * 2);
    for (let d = 0; d < defs; d++) {
      const rows = 1 + Math.floor(rng() * Math.min(3, numQubits));
      const def = new Circuit({ numQubits: rows, columns: makeColumns(rng, rows, 1 + Math.floor(rng() * 3), 2, []) });
      boxes.push([`Box${d}`, def]);
      table[`Box${d}`] = def;
    }
  }
  const columns = makeColumns(rng, numQubits, count, maxPerColumn, boxes);
  // toJson exports only the definitions in use, so keep the table equally minimal.
  const used = {};
  for (const column of columns) {
    for (const gate of column.gates) if (gate.subcircuit !== undefined) used[gate.subcircuit] = table[gate.subcircuit];
  }
  // A wide box sharing its column expands and later columns make room (a valid layout, same schedule).
  return new Circuit({ numQubits, columns: migrateLegacyLayout(columns, used), subcircuits: used });
}
