// Shared fixtures for analysis tests: a real 2-row Bell circuit, hand-written
// states per step, and a minimal controller stand-in.
import { Serializer } from '../../src/circuit/Serializer.js';
import { gateInfo } from '../../src/gates/gateInfo.js';
import { makeStepColumnMap, stepLabel } from '../../src/ui/controller/_stepColumnMap.js';

const S = Math.SQRT1_2;

export function bellCircuit() {
  return Serializer.fromJson(JSON.stringify({
    format: 'simqc-circuit', version: 1, bitOrder: 'little-endian', numQubits: 2,
    columns: [[{ gate: 'H', target: 0 }], [{ gate: 'CNOT', target: 1, controls: [{ row: 0, on: true }] }]],
  }));
}

export function facade(re, im = new Float64Array(re.length)) {
  const size = re.length;
  const n = Math.log2(size);
  return {
    numQubits: () => n, size: () => size, getRe: (i) => re[i], getIm: (i) => im[i],
    probability: (i) => re[i] * re[i] + im[i] * im[i],
  };
}

// Bell preparation: |00>, (|00>+|01>)/sqrt2, (|00>+|11>)/sqrt2.
export const BELL_STEPS = [
  Float64Array.of(1, 0, 0, 0),
  Float64Array.of(S, S, 0, 0),
  Float64Array.of(S, 0, 0, S),
];

const BELL_MAP = makeStepColumnMap([0, 1], 2);

export function bellApp(extra = {}) {
  const circuit = bellCircuit();
  return {
    currentCircuit: circuit, numQubits: 2, gateInfo, gateDescriptions: { H: 'Hadamard' }, documentEpoch: 0, cache: null,
    getStateAtStep: (step) => (BELL_STEPS[step] ? facade(BELL_STEPS[step]) : null),
    getStepTrace: () => ({ scheduleLength: 2, step: 0 }),
    describeStep: (step) => stepLabel(BELL_MAP, step),
    serialize: () => '{}',
    getQubitLimitStatus: () => ({ allowed: true, maxQubits: 20 }),
    ...extra,
  };
}

export const wholeScope = (circuit, step = 2) => ({ rows: [0, 1], columnRange: null, step, numQubits: circuit.numQubits, numColumns: circuit.columns.length });
