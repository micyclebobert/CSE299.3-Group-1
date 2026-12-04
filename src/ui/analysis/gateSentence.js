// =============================================================================
// src/ui/analysis/gateSentence.js
// -----------------------------------------------------------------------------
// One plain-language sentence for a flattened instruction, driven by the
// injected gateInfo table ("CNOT flips q1 when q0 is 1"). Pure.
// =============================================================================

const q = (row) => `q${row}`;

export function controlText(controls) {
  return (controls ?? []).map((c) => `${q(c.row)} is ${c.on === false ? 0 : 1}`).join(' and ');
}

export function gateSentence(instr, infoTable) {
  const name = instr.gateId;
  const when = controlText(instr.controls);
  const target = q(instr.target);
  const suffix = when ? ` when ${when}` : '';
  switch (name) {
    case 'CNOT': case 'Toffoli': return `${name} flips ${target}${suffix}`;
    case 'CZ': return `CZ flips the sign of the |1⟩ part of ${target}${suffix}`;
    case 'SWAP': return `SWAP exchanges ${target} and ${q(instr.target2)}${suffix}`;
    default: break;
  }
  const info = infoTable ? infoTable[name] : null;
  const what = info && info.summary ? info.summary.replace(/\.$/, '') : 'is applied';
  const angle = instr.thetaRad !== undefined ? ` (θ = ${instr.thetaRad.toFixed(3)} rad)` : '';
  const second = instr.target2 !== undefined ? ` and ${q(instr.target2)}` : '';
  return `${name} on ${target}${second}${angle}${suffix}: ${what.charAt(0).toLowerCase()}${what.slice(1)}`;
}
