// =============================================================================
// src/ui/details/gateWords.js
// -----------------------------------------------------------------------------
// Plain-language descriptions of placed gates ("H on row 1, controlled by row 0").
// Pure; gate metadata is injected as a name -> info table.
// =============================================================================

import { formatPhase } from './formatComplex.js';

const rowList = (rows) => rows.map((r) => `row ${r}`).join(', ');

export function describeGate(gate, infoTable) {
  if (gate.subcircuit !== undefined) {
    const rows = gate.rows ?? [gate.target];
    return `Subcircuit "${gate.subcircuit}" on rows ${rows[0]}–${rows[rows.length - 1]}`;
  }
  const info = infoTable ? infoTable[gate.name] : null;
  const label = info && info.fullName ? info.fullName : gate.name;
  let text = `${label} on row ${gate.target}`;
  if (gate.target2 !== undefined) text += ` and row ${gate.target2}`;
  const on = gate.controls.filter((c) => c.on === true).map((c) => c.row);
  const off = gate.controls.filter((c) => c.on === false).map((c) => c.row);
  if (on.length) text += `, controlled by ${rowList(on)}`;
  if (off.length) text += `${on.length ? ' and' : ','} anti-controlled by ${rowList(off)}`;
  if (gate.thetaRad !== undefined) text += `, θ = ${formatPhase(gate.thetaRad)}`;
  return text;
}

export const gateWords = Object.freeze({
  describeGate,
});
