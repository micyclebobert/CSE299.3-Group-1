import { test } from 'node:test';
import { strictEqual, ok } from 'node:assert';
import { paletteTooltip, formatAngle, circuitSequence } from '../../../src/ui/sidebar/paletteTooltip.js';
import { gateInfo } from '../../../src/gates/gateInfo.js';
import { gateCatalog, findGate } from '../../../src/editor/gateCatalog.js';
import { libraryEntry } from '../../../src/editor/subcircuitLibrary.js';
import { Circuit } from '../../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../../src/circuit/GateColumn.js';

test('formatAngle reads quarter-π multiples as fractions and anything else in radians', () => {
  strictEqual(formatAngle(0), '0');
  strictEqual(formatAngle(Math.PI / 2), 'π/2');
  strictEqual(formatAngle(Math.PI / 4), 'π/4');
  strictEqual(formatAngle(-3 * Math.PI / 4), '-3π/4');
  strictEqual(formatAngle(Math.PI), 'π');
  strictEqual(formatAngle(2 * Math.PI), '2π');
  strictEqual(formatAngle(1), '1.000 rad');
});

test('every catalog gate gets its full name, summary and placement hint', () => {
  for (const entry of gateCatalog()) {
    const tip = paletteTooltip(entry, gateInfo);
    ok(!tip.includes('arity'), `${entry.name}: no jargon`);
    ok(tip.includes('Drag onto the grid'), `${entry.name}: placement hint`);
    if (entry.subcircuit) continue;
    ok(tip.includes(gateInfo[entry.name].summary), `${entry.name}: summary`);
    ok(tip.includes(gateInfo[entry.name].onZero), `${entry.name}: effect on |0⟩`);
  }
});

test('rows line explains controls, swap targets and the default angle', () => {
  const toffoli = paletteTooltip(findGate('Toffoli'), gateInfo);
  ok(toffoli.startsWith('Toffoli (CCNOT)\n'));
  ok(paletteTooltip(findGate('H'), gateInfo).startsWith('Hadamard (H)\n'));
  ok(toffoli.includes('Uses 3 rows: 2 controls + 1 target'));
  ok(paletteTooltip(findGate('SWAP'), gateInfo).includes('both are swapped targets'));
  ok(paletteTooltip(findGate('Rx'), gateInfo).includes('Angle θ starts at π/2'));
  ok(paletteTooltip(findGate('H'), gateInfo).includes('Uses 1 row\n'));
});

test('without injected metadata the label still heads the tooltip', () => {
  const tip = paletteTooltip(findGate('X'), null);
  ok(tip.startsWith('X\nUses 1 row'));
});

test('subcircuit entries list their gate sequence and the right edit hint', () => {
  const builtin = paletteTooltip(findGate('Bell'), gateInfo);
  ok(builtin.startsWith('Bell State — Built-in subcircuit (2 rows)'));
  ok(builtin.includes('H 0 → CNOT 0→1'));
  ok(builtin.includes('Double-click to edit a copy'));
  const circuit = new Circuit({ numQubits: 2, columns: [new GateColumn({ gates: [new Gate({ name: 'X', target: 1, controls: [{ row: 0, on: false }] })] })] });
  const user = paletteTooltip(libraryEntry('Mine', circuit), gateInfo);
  ok(user.startsWith('Mine — Saved subcircuit (2 rows)'));
  ok(user.includes('X ○0→1'));
  ok(user.includes('right-click or Delete to delete'));
  ok(paletteTooltip({ ...libraryEntry('Mine', circuit), disabled: true }).includes('Unavailable here'));
});

test('long sequences are truncated with a count of hidden columns', () => {
  const columns = Array.from({ length: 9 }, () => new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] }));
  const seq = circuitSequence(new Circuit({ numQubits: 1, columns }));
  ok(seq.endsWith('… (+3 more columns)'));
  strictEqual(circuitSequence(new Circuit({ numQubits: 1, columns: [] })), 'empty');
});
