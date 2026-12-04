import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { gateSentence, controlText } from '../../../src/ui/analysis/gateSentence.js';
import { gateInfo } from '../../../src/gates/gateInfo.js';

const instr = (o) => ({ controls: [], ...o });

test('controlled gates read as plain sentences', () => {
  strictEqual(gateSentence(instr({ gateId: 'CNOT', target: 1, controls: [{ row: 0, on: true }] }), gateInfo), 'CNOT flips q1 when q0 is 1');
  strictEqual(gateSentence(instr({ gateId: 'Toffoli', target: 2, controls: [{ row: 0, on: true }, { row: 1, on: false }] }), gateInfo), 'Toffoli flips q2 when q0 is 1 and q1 is 0');
  strictEqual(gateSentence(instr({ gateId: 'SWAP', target: 0, target2: 2 }), gateInfo), 'SWAP exchanges q0 and q2');
  ok(gateSentence(instr({ gateId: 'CZ', target: 1, controls: [{ row: 0, on: true }] }), gateInfo).includes('when q0 is 1'));
});

test('other gates use the injected summary, with the angle for rotations', () => {
  const h = gateSentence(instr({ gateId: 'H', target: 0 }), gateInfo);
  ok(h.startsWith('H on q0: '));
  ok(gateSentence(instr({ gateId: 'Rx', target: 0, thetaRad: 1.5 }), gateInfo).includes('θ = 1.500 rad'));
  strictEqual(gateSentence(instr({ gateId: 'Foo', target: 0 }), null), 'Foo on q0: is applied');
  strictEqual(controlText(undefined), '');
});
