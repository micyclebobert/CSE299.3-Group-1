import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'node:assert';
import { Circuit } from '../../src/circuit/Circuit.js';
import { GateColumn, Gate } from '../../src/circuit/GateColumn.js';
import { Renderer } from '../../src/canvas/Renderer.js';
import { columnX, rowY } from '../../src/editor/_Layout.js';
import { theme } from '../../src/ui/style/theme.js';
import { gridGeometry as G } from '../../src/editor/gridGeometry.js';

test('renderCircuit returns rows, columns, and gate descriptor array', () => {
  const colWidth = 64;
  const colGap = 16;
  const rowHeight = 40;
  const rowGap = 8;
  const labelGutter = 48;

  const circuit = new Circuit({
    numQubits: 2,
    columns: [
      new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] }),
      new GateColumn({ gates: [new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] })] }),
    ],
  });

  const result = Renderer(circuit, theme, { colWidth, colGap, rowHeight, rowGap, labelGutter });

  strictEqual(result.rows, 2);
  strictEqual(result.columns, 2);
  ok(Array.isArray(result.gates));
  strictEqual(result.labelGutter, labelGutter);

  const hGate = result.gates.find((d) => d.kind === 'gate' && d.gateId === 'H');
  ok(hGate);
  strictEqual(hGate.x, labelGutter + columnX(0, colWidth, colGap));
  strictEqual(hGate.y, rowY(0, rowHeight, rowGap));
  strictEqual(hGate.w, colWidth);
  strictEqual(hGate.h, rowHeight);
  strictEqual(hGate.target, 0);
  strictEqual(hGate.cx, labelGutter + columnX(0, colWidth, colGap) + colWidth / 2);
  strictEqual(hGate.cy, rowY(0, rowHeight, rowGap) + rowHeight / 2);

  // Special-symbol gates render only their glyph, never a labelled rectangle.
  const cnotGate = result.gates.find((d) => d.kind === 'gate' && d.gateId === 'CNOT');
  ok(!cnotGate);
  const cnotSymbol = result.gates.find((d) => d.kind === 'targetCircle');
  ok(cnotSymbol);

  // Control line now connects gate centres, not row top edges.
  const cx = labelGutter + columnX(1, colWidth, colGap) + colWidth / 2;
  const controlLine = result.gates.find((d) => d.kind === 'controlLine');
  ok(controlLine);
  strictEqual(controlLine.x1, cx);
  strictEqual(controlLine.y1, rowY(0, rowHeight, rowGap) + rowHeight / 2);
  strictEqual(controlLine.y2, rowY(1, rowHeight, rowGap) + rowHeight / 2);

  // Control dot at the control row centre.
  const controlDot = result.gates.find((d) => d.kind === 'controlDot');
  ok(controlDot);
  strictEqual(controlDot.x, cx);
  strictEqual(controlDot.y, rowY(0, rowHeight, rowGap) + rowHeight / 2);

  // Target circle on the CNOT target gate centre.
  const targetCircle = result.gates.find((d) => d.kind === 'targetCircle');
  ok(targetCircle);
  strictEqual(targetCircle.x, cx);
  strictEqual(targetCircle.y, rowY(1, rowHeight, rowGap) + rowHeight / 2);

  // No per-gate glow; row-level glow is purity-driven (purity null => none).
  const glow = result.gates.find((d) => d.kind === 'rowGlow');
  ok(!glow);

  const labels = result.gates.filter((d) => d.kind === 'label');
  strictEqual(labels.length, 2);
  // Labels are offset into the label gutter (right-aligned), not at x=0 off-canvas.
  strictEqual(labels[0].text, 'q0');
  ok(labels[0].x < labelGutter && labels[0].x > 0);
  strictEqual(labels[0].y, rowY(0, rowHeight, rowGap) + rowHeight / 2);
  strictEqual(labels[1].text, 'q1');
  strictEqual(labels[1].x, labels[0].x);
  strictEqual(labels[1].y, rowY(1, rowHeight, rowGap) + rowHeight / 2);

  const separators = result.gates.filter((d) => d.kind === 'line' && d.x1 === d.x2 && d.y1 === 0 && d.y2 === result.rects.totalHeight);
  strictEqual(separators.length, 1);
  strictEqual(separators[0].x1, labelGutter + columnX(0, colWidth, colGap) + colWidth);
  strictEqual(separators[0].color, theme.border);

  // Horizontal row separators between rows.
  const rowSeps = result.gates.filter((d) => d.kind === 'rowSeparator');
  strictEqual(rowSeps.length, 1);
  strictEqual(rowSeps[0].y1, rowY(0, rowHeight, rowGap) + rowHeight);
  strictEqual(rowSeps[0].x1, labelGutter);
  strictEqual(rowSeps[0].x2, labelGutter + result.rects.totalWidth - labelGutter);

  strictEqual(result.rects.colWidth, colWidth);
  strictEqual(result.rects.colGap, colGap);
  strictEqual(result.rects.rowHeight, rowHeight);
  strictEqual(result.rects.rowGap, rowGap);
  strictEqual(result.rects.labelGutter, labelGutter);
  strictEqual(result.rects.totalWidth, labelGutter + (2 * (colWidth + colGap) - colGap));
  strictEqual(result.rects.totalHeight, 2 * (rowHeight + rowGap) - rowGap);

  strictEqual(circuit.columns.length, 2);
});

test('renderCircuit uses default layout dims when omitted', () => {
  const circuit = new Circuit({ numQubits: 1, columns: [new GateColumn({ gates: [new Gate({ name: 'X', target: 0 })] })] });
  const result = Renderer(circuit, theme);
  const gate = result.gates.find((d) => d.kind === 'gate');
  ok(gate);
  strictEqual(gate.x, result.labelGutter);
  strictEqual(gate.y, 0);
  strictEqual(gate.w, 64);
  strictEqual(gate.h, 40);
  strictEqual(result.rows, 1);
  strictEqual(result.columns, 1);
});

test('renderCircuit emits rowGlow when purity linear entropy is present', () => {
  const circuit = new Circuit({ numQubits: 2, columns: [] });
  const purity = new Float64Array([0, 0.5]); // row 1 maximally entangled
  const result = Renderer(circuit, theme, { purity });
  const glow = result.gates.find((d) => d.kind === 'rowGlow' && d.alpha > 0);
  ok(glow);
  strictEqual(glow.y, rowY(1, 40, 8));
  strictEqual(glow.h, 40);
});

function boxCircuit() {
  const bell = new Circuit({
    numQubits: 2,
    columns: [
      new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] }),
      new GateColumn({ gates: [new Gate({ name: 'CNOT', target: 1, controls: [{ row: 0, on: true }] })] }),
    ],
  });
  return new Circuit({
    numQubits: 4,
    columns: [new GateColumn({ gates: [new Gate({ subcircuit: 'Bell', target: 1, rowSpan: 2 })] })],
    subcircuits: { Bell: bell },
  });
}

test('renderCircuit emits one box across the covered rows and a pin per row per side', () => {
  const out = Renderer(boxCircuit(), theme, { rowHeight: 40, rowGap: 8 });
  const boxes = out.gates.filter((g) => g.kind === 'subcircuitBox');
  const pins = out.gates.filter((g) => g.kind === 'subcircuitPin');
  strictEqual(boxes.length, 1);
  strictEqual(pins.length, 4);
  strictEqual(pins.filter((p) => p.side === 'left').length, 2);
  strictEqual(boxes[0].label, 'Bell');
  strictEqual(boxes[0].y, rowY(1, 40, 8));
  strictEqual(boxes[0].h, rowY(2, 40, 8) + 40 - rowY(1, 40, 8));
  strictEqual(out.gates.some((g) => g.kind === 'gate'), false, 'no per-gate rectangle for a box');
  ok(pins.every((p) => p.y1 === p.y2));
});

test('selection and conflicts cover the whole box', () => {
  const selected = Renderer(boxCircuit(), theme, { selectedCell: { column: 0, row: 2 } });
  strictEqual(selected.gates.find((g) => g.kind === 'subcircuitBox').selected, true);
  const clear = Renderer(boxCircuit(), theme, { selectedCell: { column: 0, row: 3 } });
  strictEqual(clear.gates.find((g) => g.kind === 'subcircuitBox').selected, false);
  const conflict = Renderer(boxCircuit(), theme, { conflictCells: [{ column: 0, row: 1 }] });
  strictEqual(conflict.gates.find((g) => g.kind === 'subcircuitBox').conflict, true);
});

const oneColumn = (numQubits, gate) => new Circuit({ numQubits, columns: [new GateColumn({ gates: [gate] })] });
const GRID = { colWidth: 64, colGap: 16, rowHeight: 40, rowGap: 8, labelGutter: 56 };
const centreY = (row) => rowY(row, GRID.rowHeight, GRID.rowGap) + GRID.rowHeight / 2;

test('SWAP draws a connector between its two targets', () => {
  const result = Renderer(oneColumn(4, new Gate({ name: 'SWAP', target: 0, target2: 3 })), theme, GRID);
  const line = result.gates.find((d) => d.kind === 'swapLine');
  ok(line, 'a swapLine is emitted');
  strictEqual(line.x1, line.x2);
  strictEqual(Math.min(line.y1, line.y2), centreY(0));
  strictEqual(Math.max(line.y1, line.y2), centreY(3));
  strictEqual(result.gates.filter((d) => d.kind === 'swapCross').length, 4);
});

test('a control line to a boxed gate stops at the box edge, not the label centre', () => {
  const below = Renderer(oneColumn(3, new Gate({ name: 'Cu1', target: 2, thetaRad: 1, controls: [{ row: 0, on: true }] })), theme, GRID);
  strictEqual(below.gates.find((d) => d.kind === 'controlLine').y2, rowY(2, GRID.rowHeight, GRID.rowGap));
  const above = Renderer(oneColumn(3, new Gate({ name: 'Cu1', target: 0, thetaRad: 1, controls: [{ row: 2, on: true }] })), theme, GRID);
  strictEqual(above.gates.find((d) => d.kind === 'controlLine').y2, rowY(0, GRID.rowHeight, GRID.rowGap) + GRID.rowHeight);
});

test('breakpoint dots and the playhead are emitted after gates; the dot is centred on the column', () => {
  const circuit = oneColumn(2, new Gate({ name: 'H', target: 0 }));
  const result = Renderer(circuit, theme, { ...GRID, headerHeight: 36, breakpoints: [0], currentVirtualColumn: 0, playheadBoundary: 1 });
  const lastGate = result.gates.map((d) => d.kind).lastIndexOf('gate');
  const bpIndex = result.gates.findIndex((d) => d.kind === 'breakpointMarker');
  const curIndex = result.gates.findIndex((d) => d.kind === 'playheadLine');
  ok(bpIndex > lastGate && curIndex > lastGate, 'markers must not be covered by gate boxes');
  const bp = result.gates[bpIndex];
  strictEqual(bp.x + bp.w / 2, GRID.labelGutter + columnX(0, GRID.colWidth, GRID.colGap) + GRID.colWidth / 2);
});

test('renderCircuit caps row glow opacity so gate glyphs stay readable', () => {
  const circuit = new Circuit({ numQubits: 2, columns: [] });
  const purity = new Float64Array([0, 0.5]);
  const result = Renderer(circuit, theme, { purity });
  const glow = result.gates.find((d) => d.kind === 'rowGlow' && d.alpha > 0);
  ok(glow.alpha <= 0.3, `glow alpha ${glow.alpha} must stay translucent`);
});

const HEADER = 24;

test('every row gets a row line across the whole grid and a |0> input label beside its qN label', () => {
  const circuit = oneColumn(3, new Gate({ name: 'H', target: 1 }));
  const result = Renderer(circuit, theme, { ...GRID, minColumns: 4 });
  const lines = result.gates.filter((d) => d.kind === 'rowLine');
  strictEqual(lines.length, 3);
  const gridWidth = 4 * (GRID.colWidth + GRID.colGap) - GRID.colGap;
  lines.forEach((line, q) => {
    strictEqual(line.x1, GRID.labelGutter);
    strictEqual(line.x2, GRID.labelGutter + gridWidth);
    strictEqual(line.y1, rowY(q, GRID.rowHeight, GRID.rowGap) + GRID.rowHeight / 2);
    strictEqual(line.y1, line.y2);
  });
  const firstGate = result.gates.findIndex((d) => d.kind === 'gate');
  ok(result.gates.findIndex((d) => d.kind === 'rowLine') < firstGate, 'row lines are drawn behind gates');
  const inputs = result.gates.filter((d) => d.kind === 'inputLabel');
  strictEqual(inputs.length, 3);
  strictEqual(inputs[0].text, '|0\u27e9');
  const labels = result.gates.filter((d) => d.kind === 'label');
  ok(labels[0].x < inputs[0].x);
});

test('the ruler shows 1-based column numbers, shifts the grid down and counts toward the height', () => {
  const circuit = oneColumn(2, new Gate({ name: 'H', target: 0 }));
  const flat = Renderer(circuit, theme, { ...GRID, minColumns: 3 });
  const result = Renderer(circuit, theme, { ...GRID, minColumns: 3, headerHeight: HEADER });
  const numbers = result.gates.filter((d) => d.kind === 'rulerLabel');
  deepStrictEqual(numbers.map((d) => d.text), ['1', '2', '3']);
  ok(numbers.every((d) => d.y < HEADER));
  strictEqual(result.columns, 3);
  strictEqual(result.rects.totalHeight, flat.rects.totalHeight + HEADER);
  const hFlat = flat.gates.find((d) => d.kind === 'gate');
  const hShift = result.gates.find((d) => d.kind === 'gate');
  strictEqual(hShift.y, hFlat.y + HEADER);
  strictEqual(flat.gates.filter((d) => d.kind === 'rulerLabel').length, 0);
});

test('the breakpoint marker is drawn in the ruler under its column number', () => {
  const circuit = oneColumn(2, new Gate({ name: 'H', target: 0 }));
  const result = Renderer(circuit, theme, { ...GRID, headerHeight: HEADER, breakpoints: [0] });
  const marker = result.gates.find((d) => d.kind === 'breakpointMarker');
  ok(marker.y >= 0 && marker.y + marker.h <= HEADER);
  const label = result.gates.find((d) => d.kind === 'rulerLabel');
  strictEqual(marker.x + marker.w / 2, label.x);
  ok(result.gates.indexOf(marker) < result.gates.indexOf(label));
});

test('an empty circuit shows the hint, a circuit with gates does not', () => {
  const empty = Renderer(new Circuit({ numQubits: 2, columns: [] }), theme, { ...GRID, minColumns: 8, emptyHint: 'hint' });
  strictEqual(empty.columns, 8);
  strictEqual(empty.gates.filter((d) => d.kind === 'emptyHint').length, 1);
  const filled = Renderer(oneColumn(2, new Gate({ name: 'H', target: 0 })), theme, { ...GRID, minColumns: 8, emptyHint: 'hint' });
  strictEqual(filled.gates.filter((d) => d.kind === 'emptyHint').length, 0);
});

test('gate boxes are outlined and tinted by family, subcircuit boxes use the subcircuit colour', () => {
  const colourOf = (name, extra = {}) => Renderer(oneColumn(2, new Gate({ name, target: 0, ...extra })), theme, GRID).gates.find((d) => d.kind === 'gate');
  strictEqual(colourOf('H').tint, theme.gateSingle);
  strictEqual(colourOf('S').stroke, theme.gatePhase);
  strictEqual(colourOf('Rx', { thetaRad: 1 }).tint, theme.gateRotation);
  const sub = Renderer(boxCircuit(), theme, GRID);
  strictEqual(sub.gates.find((d) => d.kind === 'subcircuitBox').tint, theme.gateSubcircuit);
  const selected = Renderer(oneColumn(2, new Gate({ name: 'H', target: 0 })), theme, { ...GRID, selectedCell: { column: 0, row: 0 } });
  strictEqual(selected.gates.find((d) => d.kind === 'gate').stroke, theme.focus);
});

test('highlightBasis marks the rows whose bit is 1 with an accent label and band', () => {
  const circuit = new Circuit({ numQubits: 3, columns: [] });
  const plain = Renderer(circuit, theme, {});
  const marked = Renderer(circuit, theme, { highlightBasis: 5 });
  const labels = marked.gates.filter((g) => g.kind === 'label');
  deepStrictEqual(labels.map((g) => g.basisBit), [true, false, true]);
  strictEqual(labels[0].color, theme.accent);
  strictEqual(labels[1].color, theme.foreground);
  strictEqual(marked.gates.filter((g) => g.kind === 'rowGlow' && g.color === theme.accent).length, 2);
  strictEqual(plain.gates.filter((g) => g.kind === 'rowGlow').length, 0);
});

const stepBody = (n) => new Circuit({ numQubits: 2, columns: Array.from({ length: n }, () => new GateColumn({ gates: [new Gate({ name: 'H', target: 0 })] })) });
const spanBoxCircuit = (expanded, anchor = 0, n = 3) => {
  const columns = Array.from({ length: anchor + 1 }, () => new GateColumn({ gates: [] }));
  columns[anchor] = new GateColumn({ gates: [new Gate({ subcircuit: 'B', target: 1, rowSpan: 2, expanded })] });
  return new Circuit({ numQubits: 3, columns, subcircuits: { B: stepBody(n) } });
};
const spanBoxOf = (out) => out.gates.find((d) => d.kind === 'subcircuitBox');
const spanOpts = { colWidth: G.colWidth, colGap: G.colGap, rowHeight: G.rowHeight, rowGap: G.rowGap, labelGutter: G.labelGutter };

test('expanded box spans its covered columns with pins at the far end and a trailing extent', () => {
  const circuit = spanBoxCircuit(true, 1);
  const out = Renderer(circuit, theme, spanOpts);
  const box = spanBoxOf(out);
  const left = G.labelGutter + G.colPitch;
  strictEqual(box.expanded, true);
  strictEqual(box.span, 3);
  strictEqual(box.steps, 3);
  strictEqual(box.x, left);
  strictEqual(box.w, 3 * G.colPitch - G.colGap);
  strictEqual(box.stepSeparators.length, 2);
  const rights = out.gates.filter((d) => d.kind === 'subcircuitPin' && d.side === 'right');
  ok(rights.length > 0 && rights.every((p) => p.x1 === left + box.w));
  strictEqual(out.columns, circuit.columns.length + 2);
  strictEqual(out.rects.totalWidth, G.labelGutter + out.columns * G.colPitch - G.colGap);
});

test('collapsed multi-step box stays one column wide and carries a steps badge', () => {
  const box = spanBoxOf(Renderer(spanBoxCircuit(false), theme, spanOpts));
  strictEqual(box.w, G.colWidth);
  strictEqual(box.span, 1);
  strictEqual(box.steps, 3);
  strictEqual(box.expanded, false);
  strictEqual(box.badge, '3 steps');
  strictEqual(box.stepSeparators.length, 0);
  strictEqual(spanBoxOf(Renderer(spanBoxCircuit(false, 0, 1), theme, spanOpts)).badge, null);
});

test('hover, selection and conflict on any span cell mark the expanded box', () => {
  const circuit = spanBoxCircuit(true);
  for (let column = 0; column < 3; column++) {
    const cell = { column, row: 2 };
    strictEqual(spanBoxOf(Renderer(circuit, theme, { ...spanOpts, hoverCell: cell })).hovered, true);
    strictEqual(spanBoxOf(Renderer(circuit, theme, { ...spanOpts, selectedCell: cell })).selected, true);
    strictEqual(spanBoxOf(Renderer(circuit, theme, { ...spanOpts, conflictCells: [cell] })).conflict, true);
  }
  strictEqual(spanBoxOf(Renderer(circuit, theme, { ...spanOpts, hoverCell: { column: 3, row: 2 } })).hovered, false);
  strictEqual(spanBoxOf(Renderer(circuit, theme, { ...spanOpts, hoverCell: { column: 1, row: 0 } })).hovered, false);
  // A collapsed box is only hovered in its own column.
  strictEqual(spanBoxOf(Renderer(spanBoxCircuit(false), theme, { ...spanOpts, hoverCell: { column: 1, row: 2 } })).hovered, false);
});
