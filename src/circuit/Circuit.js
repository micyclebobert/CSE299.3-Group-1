// =============================================================================
// src/circuit/Circuit.js
// -----------------------------------------------------------------------------
// MEMBER 3 STUB — this file is owned by Member 3 in Sprint 2.
//
// Minimal, correct implementation so Member 4 (Serializer) can develop in
// parallel. Member 3 will extend this with the full API (mutation helpers,
// subcircuit embedding, column insertion, validation against numQubits, etc.)
// but MUST preserve the public API exported here:
//
//   class Circuit {
//     constructor({ numQubits, columns })
//     get numQubits()
//     get columns()                       // GateColumn[]
//     isEqualTo(other)                    // deep structural equality
//   }
// =============================================================================

import { GateColumn } from './GateColumn.js';
import { widthTable, layoutConflicts, describeConflict } from './_boxLayout.js';

function checkSubcircuits(numQubits, columns, table, where) {
  for (const column of columns) {
    for (const gate of column.gates) {
      if (gate.subcircuit === undefined) {
        for (const row of gate.rows) {
          if (row >= numQubits) {
            throw new RangeError(`${where}: gate '${gate.name}' uses row ${row} but the circuit has only ${numQubits} rows`);
          }
        }
        continue;
      }
      const def = table[gate.subcircuit];
      if (!def) throw new Error(`${where}: subcircuit '${gate.subcircuit}' is not defined`);
      if (gate.rowSpan !== def.numQubits) {
        throw new Error(`${where}: subcircuit '${gate.subcircuit}' spans ${gate.rowSpan} rows but is defined with ${def.numQubits}`);
      }
      if (gate.target + gate.rowSpan > numQubits) {
        throw new Error(`${where}: subcircuit '${gate.subcircuit}' at row ${gate.target} runs past the last qubit row`);
      }
    }
  }
}

// Box placement (spans, exclusive columns) of the root and every definition, all measured with the
// root table: a definition that grew elsewhere can make an unchanged layout invalid.
function checkLayout(columns, table) {
  const widthOf = widthTable(table);
  const scopes = [['Circuit', columns], ...Object.keys(table).map((name) => [`subcircuit '${name}'`, table[name].columns])];
  for (const [where, cols] of scopes) {
    if (where !== 'Circuit') {
      for (const column of cols) {
        for (const gate of column.gates) {
          if (gate.subcircuit !== undefined && table[gate.subcircuit] && table[gate.subcircuit].numQubits !== gate.rowSpan) {
            throw new Error(`${where}: subcircuit '${gate.subcircuit}' spans ${gate.rowSpan} rows but is defined with ${table[gate.subcircuit].numQubits}`);
          }
        }
      }
    }
    const conflicts = layoutConflicts(cols, widthOf);
    if (conflicts.length > 0) throw new Error(`${where}: layout conflict: ${describeConflict(conflicts[0], widthOf)}`);
  }
}

function usedNames(columns) {
  const names = new Set();
  for (const column of columns) {
    for (const gate of column.gates) if (gate.subcircuit !== undefined) names.add(gate.subcircuit);
  }
  return names;
}

function checkNoCycles(table) {
  const state = new Map();
  const visit = (name) => {
    if (state.get(name) === 2) return;
    if (state.get(name) === 1) throw new Error(`Subcircuit cycle detected through '${name}'`);
    state.set(name, 1);
    for (const next of usedNames(table[name].columns)) {
      if (!table[next]) throw new Error(`Subcircuit '${name}' uses undefined subcircuit '${next}'`);
      visit(next);
    }
    state.set(name, 2);
  };
  for (const name of Object.keys(table)) visit(name);
}

/**
 * A quantum circuit: numQubits qubit rows plus an ordered list of GateColumns.
 *
 * @example
 *   new Circuit({
 *     numQubits: 2,
 *     columns: [
 *       new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] }),
 *       new GateColumn({ gates: [new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] })] }),
 *     ],
 *   });
 */
export class Circuit {
  constructor({ numQubits, columns, subcircuits = {} }) {
    if (!Number.isInteger(numQubits) || numQubits < 1) {
      throw new TypeError(`Circuit numQubits must be a positive integer, got: ${String(numQubits)}`);
    }
    if (!Array.isArray(columns)) {
      throw new TypeError(`Circuit columns must be an array, got: ${typeof columns}`);
    }
    this._numQubits = numQubits;
    this._columns = columns.map((c) => {
      if (!(c instanceof GateColumn)) {
        throw new TypeError('Every column in a Circuit must be a GateColumn instance');
      }
      return c; // GateColumn is frozen, no need to clone
    });
    Object.freeze(this._columns);
    if (!subcircuits || typeof subcircuits !== 'object') {
      throw new TypeError('Circuit subcircuits must be an object mapping names to Circuits');
    }
    const table = Object.create(null); // null prototype: names like '__proto__' or 'toString' are plain keys
    for (const name of Object.keys(subcircuits).sort()) {
      if (!(subcircuits[name] instanceof Circuit)) {
        throw new TypeError(`Subcircuit '${name}' must be a Circuit instance`);
      }
      table[name] = subcircuits[name];
    }
    this._subcircuits = Object.freeze(table);
    checkSubcircuits(numQubits, this._columns, this._subcircuits, 'Circuit');
    checkNoCycles(this._subcircuits);
    checkLayout(this._columns, this._subcircuits);
    Object.freeze(this);
  }

  get numQubits() { return this._numQubits; }
  get columns() { return this._columns; }
  /** Frozen name -> Circuit table of every definition this circuit uses (any depth). */
  get subcircuits() { return this._subcircuits; }

  isEqualTo(other) {
    if (!(other instanceof Circuit)) return false;
    if (this._numQubits !== other._numQubits) return false;
    if (this._columns.length !== other._columns.length) return false;
    for (let i = 0; i < this._columns.length; i++) {
      if (!this._columns[i].isEqualTo(other._columns[i])) return false;
    }
    const names = Object.keys(this._subcircuits);
    if (names.length !== Object.keys(other._subcircuits).length) return false;
    for (const name of names) {
      const theirs = other._subcircuits[name];
      if (!theirs || !this._subcircuits[name].isEqualTo(theirs)) return false;
    }
    return true;
  }

  /** New Circuit with the same rows and subcircuit table but different columns. */
  withColumns(columns) {
    return new Circuit({ numQubits: this._numQubits, columns, subcircuits: this._subcircuits });
  }

  /** New Circuit with a different subcircuit table (same rows and columns). */
  withSubcircuits(subcircuits) {
    return new Circuit({ numQubits: this._numQubits, columns: this._columns, subcircuits });
  }

  /**
   * Return a new Circuit with `column` inserted at `index` (immutable).
   */
  withColumnAt(index, column) {
    if (!(column instanceof GateColumn)) {
      throw new TypeError(
        `withColumnAt expects a GateColumn instance, got: ${
          column && column.constructor && column.constructor.name
        }`
      );
    }
    if (!Number.isInteger(index) || index < 0 || index > this._columns.length) {
      throw new RangeError(
        `Column index ${index} is out of range [0, ${this._columns.length}]`
      );
    }
    const next = [...this._columns];
    next.splice(index, 0, column);
    return new Circuit({ numQubits: this._numQubits, columns: next, subcircuits: this._subcircuits });
  }

  /**
   * Return a new Circuit with a different qubit count (immutable).
   * Columns are carried over unchanged; callers must ensure gate targets remain valid.
   */
  withRows(numQubits, columns = this._columns) {
    if (!Number.isInteger(numQubits) || numQubits < 1) {
      throw new TypeError(`withRows expects a positive integer, got: ${String(numQubits)}`);
    }
    return new Circuit({ numQubits, columns, subcircuits: this._subcircuits });
  }
}


