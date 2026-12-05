// =============================================================================
// src/circuit/Serializer.js
//
//   {
//     "format": "simqc-circuit",
//     "version": 1,
//     "bitOrder": "little-endian",
//     "numQubits": <positive integer>,
//     "columns": [
//       [ { "gate": "H", "target": 0 } ],
//       [ { "gate": "CNOT", "target": 1,
//           "controls": [ { "row": 0, "on": true } ] } ]
//     ]
//   }
//
// Optional "subcircuits" object (name -> { numQubits, columns }) defines the
// boxes used by { "subcircuit": name, "target": row, "rowSpan": n, "expanded"?: true }.
//   toJson(circuit)  -> string     (pretty-printed, 2-space indent)
//   fromJson(text)   -> Circuit    (strict validation; throws SerializerError)
// =============================================================================

import { Circuit } from './Circuit.js';
import { Gate, GateColumn } from './GateColumn.js';
import { migrateLegacyLayout } from './_layoutRepair.js';

// ---------------------------------------------------------------------------
// Format constants — single source of truth.
// ---------------------------------------------------------------------------
const FORMAT = 'simqc-circuit';
const VERSION = 1;
const BIT_ORDER = 'little-endian';

class SerializerError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SerializerError';
  }
}

// Run a model constructor, re-throwing its validation errors as SerializerError.
function guard(where, build) {
  try {
    return build();
  } catch (err) {
    if (err instanceof SerializerError) throw err;
    throw new SerializerError(`${where}: ${err.message}`);
  }
}

export function toJson(circuit) {
  if (!(circuit instanceof Circuit)) {
    throw new TypeError(`toJson expects a Circuit instance, got: ${circuit && circuit.constructor && circuit.constructor.name}`);
  }

  const columnsJson = circuit.columns.map((column) => {
    if (!(column instanceof GateColumn)) {
      throw new TypeError('Every column must be a GateColumn instance');
    }
    return column.gates.map((gate) => gateToJson(gate));
  });

  const doc = {
    format: FORMAT,
    version: VERSION,
    bitOrder: BIT_ORDER,
    numQubits: circuit.numQubits,
  };
  const subcircuits = usedDefinitions(circuit);
  if (Object.keys(subcircuits).length > 0) doc.subcircuits = subcircuits;
  doc.columns = columnsJson;
  return JSON.stringify(doc, null, 2);
}

function boxNames(columns) {
  const names = [];
  for (const column of columns) {
    for (const gate of column.gates) if (gate.subcircuit !== undefined) names.push(gate.subcircuit);
  }
  return names;
}

// Only the definitions the circuit actually uses, at any depth, sorted by name.
function usedDefinitions(circuit) {
  const needed = new Set();
  const pending = boxNames(circuit.columns);
  while (pending.length > 0) {
    const name = pending.pop();
    if (needed.has(name)) continue;
    needed.add(name);
    pending.push(...boxNames(circuit.subcircuits[name].columns));
  }
  const out = Object.create(null);
  for (const name of [...needed].sort()) {
    const def = circuit.subcircuits[name];
    out[name] = {
      numQubits: def.numQubits,
      columns: def.columns.map((column) => column.gates.map((gate) => gateToJson(gate))),
    };
  }
  return out;
}

// One Gate as its canonical descriptor. Key order: gate, target, target2?, thetaRad?, controls?.
function gateToJson(gate) {
  if (!(gate instanceof Gate)) {
    throw new TypeError('Every gate must be a Gate instance');
  }
  if (gate.subcircuit !== undefined) {
    const box = { subcircuit: gate.subcircuit, target: gate.target, rowSpan: gate.rowSpan };
    if (gate.expanded) box.expanded = true;
    return box;
  }
  const obj = { gate: gate.name, target: gate.target };
  if (gate.target2 !== undefined) {
    obj.target2 = gate.target2;
  }
  if (gate.thetaRad !== undefined) {
    obj.thetaRad = gate.thetaRad;
  }
  if (gate.controls.length > 0) {
    // Controls always emitted in array order, each as { row, on }.
    obj.controls = gate.controls.map((c) => ({ row: c.row, on: c.on }));
  }
  return obj;
}

export function fromJson(text) {
  if (typeof text !== 'string') {
    throw new SerializerError(`fromJson expects a string, got: ${typeof text}`);
  }
  if (text.length === 0) {
    throw new SerializerError('fromJson received an empty string');
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new SerializerError(`Invalid JSON: ${err.message}`);
  }

  return parseCircuitDocument(parsed);
}

function parseCircuitDocument(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new SerializerError('Top-level JSON value must be an object');
  }

  // --- Required header fields -------------------------------------------------
  if (doc.format !== FORMAT) {
    throw new SerializerError(
      `Missing or invalid 'format' field: expected "${FORMAT}", got: ${JSON.stringify(doc.format)}`,
    );
  }
  if (doc.version !== VERSION) {
    throw new SerializerError(
      `Unsupported 'version' field: expected ${VERSION}, got: ${JSON.stringify(doc.version)}`,
    );
  }
  if (doc.bitOrder !== BIT_ORDER) {
    throw new SerializerError(
      `Unsupported 'bitOrder' field: expected "${BIT_ORDER}", got: ${JSON.stringify(doc.bitOrder)}`,
    );
  }

  // --- numQubits --------------------------------------------------------------
  if (!Number.isInteger(doc.numQubits) || doc.numQubits < 1) {
    throw new SerializerError(
      `'numQubits' must be a positive integer, got: ${JSON.stringify(doc.numQubits)}`,
    );
  }

  // --- columns ----------------------------------------------------------------
  if (!Array.isArray(doc.columns)) {
    throw new SerializerError(
      `'columns' must be an array, got: ${doc.columns === null ? 'null' : typeof doc.columns}`,
    );
  }

  const columns = doc.columns.map((col, colIdx) => parseColumn(col, colIdx));
  const subcircuits = parseDefinitions(doc.subcircuits);
  checkBoxes(doc.numQubits, columns, subcircuits, 'top-level circuit');

  const table = buildTable(subcircuits);
  const laidOut = guard('top-level circuit', () => migrateLegacyLayout(columns, table));
  return guard('top-level circuit', () => new Circuit({ numQubits: doc.numQubits, columns: laidOut, subcircuits: table }));
}

function parseDefinitions(raw) {
  if (raw === undefined) return Object.create(null);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new SerializerError("'subcircuits' must be an object mapping names to definitions");
  }
  const defs = Object.create(null); // names such as '__proto__' stay plain keys
  for (const name of Object.keys(raw)) {
    const def = raw[name];
    const where = `subcircuit '${name}'`;
    if (!def || typeof def !== 'object' || Array.isArray(def)) {
      throw new SerializerError(`Definition of ${where} must be an object`);
    }
    for (const k of Object.keys(def)) {
      if (k !== 'numQubits' && k !== 'columns') {
        throw new SerializerError(`Definition of ${where} has unexpected field '${k}' (allowed: numQubits, columns)`);
      }
    }
    if (!Number.isInteger(def.numQubits) || def.numQubits < 1) {
      throw new SerializerError(`Definition of ${where} has invalid 'numQubits': ${JSON.stringify(def.numQubits)}`);
    }
    if (!Array.isArray(def.columns)) {
      throw new SerializerError(`Definition of ${where} must have a 'columns' array`);
    }
    defs[name] = {
      numQubits: def.numQubits,
      columns: def.columns.map((col, colIdx) => parseColumn(col, colIdx)),
    };
  }
  for (const name of Object.keys(defs)) {
    checkBoxes(defs[name].numQubits, defs[name].columns, defs, `subcircuit '${name}'`);
  }
  return defs;
}

// Every box must name a known definition, match its row count and fit its circuit.
function checkBoxes(numQubits, columns, defs, where) {
  for (const column of columns) {
    for (const gate of column.gates) {
      if (gate.subcircuit === undefined) continue;
      const def = defs[gate.subcircuit];
      if (!def) throw new SerializerError(`${where} references undefined subcircuit '${gate.subcircuit}'`);
      if (gate.rowSpan !== def.numQubits) {
        throw new SerializerError(
          `${where}: box '${gate.subcircuit}' has rowSpan ${gate.rowSpan} but the definition has ${def.numQubits} rows`,
        );
      }
      if (gate.target + gate.rowSpan > numQubits) {
        throw new SerializerError(`${where}: box '${gate.subcircuit}' at row ${gate.target} runs past the last qubit row`);
      }
    }
  }
}

// Build definition Circuits dependencies-first; each carries its own closure table.
function buildTable(defs) {
  const built = Object.create(null);
  const visiting = new Set();
  const build = (name) => {
    if (built[name]) return built[name];
    if (visiting.has(name)) throw new SerializerError(`Subcircuit cycle detected through '${name}'`);
    visiting.add(name);
    const own = Object.create(null);
    for (const dep of new Set(boxNames(defs[name].columns))) {
      own[dep] = build(dep);
      Object.assign(own, own[dep].subcircuits);
    }
    visiting.delete(name);
    built[name] = guard(`subcircuit '${name}'`, () => new Circuit({ numQubits: defs[name].numQubits, columns: migrateLegacyLayout(defs[name].columns, own), subcircuits: own }));
    return built[name];
  };
  for (const name of Object.keys(defs)) build(name);
  return built;
}

function parseColumn(col, colIdx) {
  if (!Array.isArray(col)) {
    throw new SerializerError(
      `Column ${colIdx} must be an array of gate descriptors, got: ${col === null ? 'null' : typeof col}`,
    );
  }
  const gates = col.map((g, gateIdx) => parseGateDescriptor(g, colIdx, gateIdx));
  return guard(`column ${colIdx}`, () => new GateColumn({ gates }));
}

const GATE_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,31}$/; // identifiers only; markup is rejected

function parseGateDescriptor(g, colIdx, gateIdx) {
  const where = `column ${colIdx} gate ${gateIdx}`;
  if (!g || typeof g !== 'object' || Array.isArray(g)) {
    throw new SerializerError(`Gate descriptor at ${where} must be an object`);
  }
  if (g.subcircuit !== undefined) return parseBoxDescriptor(g, where);

  if (typeof g.gate !== 'string' || g.gate.length === 0) {
    throw new SerializerError(
      `Gate at ${where} has missing or invalid 'gate' field: ${JSON.stringify(g.gate)}`,
    );
  }
  if (!GATE_NAME_PATTERN.test(g.gate)) {
    throw new SerializerError(`Gate at ${where} has invalid gate name ${JSON.stringify(g.gate.slice(0, 40))} (letters, digits, underscores; start with a letter)`);
  }

  // target
  if (!Number.isInteger(g.target) || g.target < 0) {
    throw new SerializerError(
      `Gate at ${where} has invalid 'target' field (must be a non-negative integer): ${JSON.stringify(g.target)}`,
    );
  }

  // controls (optional; if present must be array of { row, on })
  let controls = [];
  if (g.controls !== undefined) {
    if (!Array.isArray(g.controls)) {
      throw new SerializerError(
        `Gate at ${where} has non-array 'controls' field: ${typeof g.controls}`,
      );
    }
    controls = g.controls.map((c, i) => parseControlDescriptor(c, where, i));
  }

  const allowed = new Set(['gate', 'target', 'target2', 'thetaRad', 'controls']);
  for (const k of Object.keys(g)) {
    if (!allowed.has(k)) {
      throw new SerializerError(
        `Gate at ${where} has unexpected field '${k}' (allowed: gate, target, target2, thetaRad, controls)`,
      );
    }
  }

  let target2 = undefined;
  if (g.target2 !== undefined) {
    if (!Number.isInteger(g.target2) || g.target2 < 0) {
      throw new SerializerError(
        `Gate at ${where} has invalid 'target2' field (must be a non-negative integer): ${JSON.stringify(g.target2)}`,
      );
    }
    target2 = g.target2;
  }
  let thetaRad = undefined;
  if (g.thetaRad !== undefined) {
    if (typeof g.thetaRad !== 'number' || !Number.isFinite(g.thetaRad)) {
      throw new SerializerError(
        `Gate at ${where} has invalid 'thetaRad' field (must be a finite number): ${JSON.stringify(g.thetaRad)}`,
      );
    }
    thetaRad = g.thetaRad;
  }

  return guard(where, () => new Gate({ name: g.gate, target: g.target, target2, thetaRad, controls }));
}

function parseBoxDescriptor(g, where) {
  if (typeof g.subcircuit !== 'string' || g.subcircuit.length === 0) {
    throw new SerializerError(`Box at ${where} has invalid 'subcircuit' name: ${JSON.stringify(g.subcircuit)}`);
  }
  for (const k of Object.keys(g)) {
    if (k !== 'subcircuit' && k !== 'target' && k !== 'rowSpan' && k !== 'expanded') {
      throw new SerializerError(`Box at ${where} has unexpected field '${k}' (allowed: subcircuit, target, rowSpan, expanded)`);
    }
  }
  if (g.expanded !== undefined && typeof g.expanded !== 'boolean') {
    throw new SerializerError(`Box at ${where} has invalid 'expanded' field (must be a boolean): ${JSON.stringify(g.expanded)}`);
  }
  if (!Number.isInteger(g.target) || g.target < 0) {
    throw new SerializerError(`Box at ${where} has invalid 'target' field (must be a non-negative integer): ${JSON.stringify(g.target)}`);
  }
  if (!Number.isInteger(g.rowSpan) || g.rowSpan < 1) {
    throw new SerializerError(`Box at ${where} has invalid 'rowSpan' field (must be a positive integer): ${JSON.stringify(g.rowSpan)}`);
  }
  return guard(where, () => new Gate({ subcircuit: g.subcircuit, target: g.target, rowSpan: g.rowSpan, expanded: g.expanded === true }));
}

function parseControlDescriptor(c, where, idx) {
  const sub = `${where} control ${idx}`;
  if (!c || typeof c !== 'object' || Array.isArray(c)) {
    throw new SerializerError(`Control at ${sub} must be an object`);
  }
  if (!Number.isInteger(c.row) || c.row < 0) {
    throw new SerializerError(
      `Control at ${sub} has invalid 'row' field (must be a non-negative integer): ${JSON.stringify(c.row)}`,
    );
  }
  if (typeof c.on !== 'boolean') {
    throw new SerializerError(
      `Control at ${sub} has invalid 'on' field (must be a boolean): ${JSON.stringify(c.on)}`,
    );
  }
  const allowed = new Set(['row', 'on']);
  for (const k of Object.keys(c)) {
    if (!allowed.has(k)) {
      throw new SerializerError(
        `Control at ${sub} has unexpected field '${k}' (allowed: row, on)`,
      );
    }
  }
  return { row: c.row, on: c.on };
}

export { SerializerError };

/** Primary export matching the base filename: static facade over toJson/fromJson. */
export class Serializer {
  static toJson(circuit) {
    return toJson(circuit);
  }

  static fromJson(text) {
    return fromJson(text);
  }
}
