// =============================================================================
// src/sim/stepTraceApply.js
// -----------------------------------------------------------------------------
// Tiered step trace helper: applies a single ExecutionColumn to state-vector
// buffers in place. Mirrors the per-instruction dispatch in Evaluator.js.
// =============================================================================

import * as Kernel from './kernel.js';
import { getGate } from '../circuit/GateRegistry.js';

const NORM_TOLERANCE = 1e-9;

// Debug-mode per-gate check: throws on NaN/Infinity, warns and renormalizes
// in place when |norm^2 - 1| exceeds tolerance.
function checkNormalization(re, im, instr) {
  let sum = 0.0;
  for (let i = 0; i < re.length; i++) {
    sum += re[i] * re[i] + im[i] * im[i];
  }
  if (!Number.isFinite(sum)) {
    throw new Error(`Non-finite amplitude after gate ${instr.gateId}`);
  }
  if (Math.abs(sum - 1) > NORM_TOLERANCE) {
    console.warn(
      `Norm drift after gate ${instr.gateId}: normSquared=${sum}; renormalizing`,
    );
    const norm = Math.sqrt(sum);
    if (norm === 0.0) {
      throw new Error(`Zero state vector after gate ${instr.gateId}`);
    }
    for (let i = 0; i < re.length; i++) {
      re[i] /= norm;
      im[i] /= norm;
    }
  }
}

export function applyColumn(re, im, n, column, checkNorm = false) {
  const instructions = column.instructions;
  for (let k = 0; k < instructions.length; k++) {
    const instr = instructions[k];
    const gateId = instr.gateId;
    const target = instr.target;
    const controls = instr.controls || [];

    let controlMask = 0;
    let antiControlMask = 0;
    for (let m = 0; m < controls.length; m++) {
      const control = controls[m];
      if (control.on) {
        controlMask |= 1 << control.row;
      } else {
        antiControlMask |= 1 << control.row;
      }
    }

    if (gateId === 'CNOT') {
      if (controls.length !== 1) {
        throw new Error(`CNOT requires exactly one control, got ${controls.length}`);
      }
      if (antiControlMask === 0) {
        Kernel.applyCnot(re, im, n, controls[0].row, target);
      } else {
        Kernel.apply1QubitOp(re, im, n, target, getGate('X'), controlMask, antiControlMask);
      }
    } else if (gateId === 'CZ') {
      if (controls.length !== 1) {
        throw new Error(`CZ requires exactly one control, got ${controls.length}`);
      }
      if (antiControlMask === 0) {
        Kernel.applyCz(re, im, n, controls[0].row, target);
      } else {
        Kernel.apply1QubitOp(re, im, n, target, getGate('Z'), controlMask, antiControlMask);
      }
    } else if (gateId === 'SWAP') {
      if (controls.length !== 0) {
        throw new Error(`SWAP requires no controls, got ${controls.length}`);
      }
      const target2 = instr.target2;
      if (!Number.isInteger(target2) || target2 < 0) {
        throw new Error('SWAP requires a second target qubit row (target2)');
      }
      Kernel.applySwap(re, im, n, target, target2);
    } else if (gateId === 'Toffoli') {
      if (controls.length !== 2) {
        throw new Error(`Toffoli requires exactly two controls, got ${controls.length}`);
      }
      if (antiControlMask === 0) {
        Kernel.applyToffoli(re, im, n, controls[0].row, controls[1].row, target);
      } else {
        Kernel.apply1QubitOp(re, im, n, target, getGate('X'), controlMask, antiControlMask);
      }
    } else {
      const gateFlat = getGate(gateId, instr.thetaRad);
      if (!gateFlat) {
        throw new Error(`Unknown gate: ${gateId}`);
      }
      Kernel.apply1QubitOp(
        re, im, n, target, gateFlat, controlMask, antiControlMask,
      );
    }
    if (checkNorm) checkNormalization(re, im, instr);
  }
}

export const stepTraceApply = Object.freeze({
  applyColumn,
});
