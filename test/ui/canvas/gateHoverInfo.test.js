import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'node:assert';
import { gateHoverInfo, formatTheta } from '../../../src/ui/canvas/gateHoverInfo.js';
import { gateInfo } from '../../../src/gates/gateInfo.js';
import { GATE_CATALOG } from '../../../src/editor/gateCatalog.js';
import { Circuit } from '../../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../../src/circuit/GateColumn.js';

const steps = (n) => new Circuit({ numQubits: 2, columns: Array.from({ length: n }, () => new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] })) });

test('injected metadata supplies title, description and effect lines for every catalogued gate', () => {
  for (const entry of GATE_CATALOG.filter((e) => !e.subcircuit)) {
    const info = gateHoverInfo({ name: entry.name, target: 0, controls: [] }, gateInfo);
    ok(info.title.includes(gateInfo[entry.name].fullName), entry.name);
    ok(info.title.includes(entry.name), entry.name);
    strictEqual(info.description, gateInfo[entry.name].summary, entry.name);
    ok(info.lines.includes(gateInfo[entry.name].onZero), entry.name);
    ok(info.lines.includes(gateInfo[entry.name].onOne), entry.name);
  }
});

test('without injected metadata only the gate name is shown', () => {
  const info = gateHoverInfo({ name: 'H' });
  strictEqual(info.title, 'H');
  strictEqual(info.description, 'Custom gate.');
  deepStrictEqual(info.lines, []);
});

test('theta is reported only for gates that carry one, in fraction, radians and degrees', () => {
  strictEqual(gateHoverInfo({ name: 'H' }, gateInfo).theta, null);
  strictEqual(gateHoverInfo({ name: 'Rx', thetaRad: 1.5 }, gateInfo).theta, 1.5);
  const half = formatTheta(Math.PI / 2);
  ok(half.includes('π') && half.includes('1.571') && half.includes('90.0'), half);
  ok(formatTheta(1).includes('1.000 rad') && formatTheta(1).includes('57.3'));
});

test('placement line names column, target, controls and anti-controls', () => {
  const gate = { name: 'X', target: 2, controls: [{ row: 0, on: true }, { row: 1, on: false }] };
  const text = gateHoverInfo(gate, gateInfo, { column: 3 }).lines.join('\n');
  ok(/Column 4/.test(text) && /target row 2/.test(text) && text.includes('●0') && text.includes('○1'));
});

test('swap shows its second target', () => {
  const text = gateHoverInfo({ name: 'SWAP', target: 0, target2: 3, controls: [] }, gateInfo, { column: 0 }).lines.join('\n');
  ok(/second target row 3/.test(text));
});

test('subcircuit reports name, rows and inner column count when the table is reachable', () => {
  const gate = { subcircuit: 'Bell', rowSpan: 2, rows: [1, 2], target: 1, controls: [] };
  const info = gateHoverInfo(gate, gateInfo, { column: 0, subcircuits: { Bell: steps(3) } });
  ok(info.title.includes('Bell'));
  const text = info.lines.join('\n');
  ok(/Rows 1–2/.test(text) && /3 inner columns/.test(text));
  ok(!gateHoverInfo(gate, gateInfo).lines.join('').includes('inner'));
});

test('interaction hint is present and unknown or missing gates are handled', () => {
  ok(/drag/.test(gateHoverInfo({ name: 'H' }, gateInfo).hint));
  strictEqual(gateHoverInfo({ name: 'Weird' }, gateInfo).title, 'Weird');
  strictEqual(gateHoverInfo(null, gateInfo), null);
});

test('subcircuit hover states the mode and width', () => {
  const subcircuits = { Bell: steps(3), One: steps(1) };
  const text = (gate) => gateHoverInfo(gate, gateInfo, { column: 0, subcircuits }).lines.join('\n');
  const box = { subcircuit: 'Bell', rowSpan: 2, rows: [0, 1], target: 0, controls: [] };
  ok(/Collapsed: runs 3 steps in one column \(expand to place gates beside it\)/.test(text(box)));
  ok(/Expanded across 3 columns/.test(text({ ...box, expanded: true })));
  ok(/Collapsed: runs 1 step in one column/.test(text({ ...box, subcircuit: 'One' })));
  ok(/Expanded across 1 column$/m.test(text({ ...box, subcircuit: 'One', expanded: true })));
});
