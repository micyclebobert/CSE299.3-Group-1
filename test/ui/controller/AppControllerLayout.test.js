import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { gateCatalog } from '../../../src/editor/gateCatalog.js';
import { Interaction } from '../../../src/editor/Interaction.js';
import { Selection } from '../../../src/editor/Selection.js';
import { make, col, H, Z, box, boxes } from '../../helpers/planFixtures.js';

function makeElement() {
  return {
    textContent: '', className: '', style: {}, dataset: {},
    appendChild(child) { return child; }, addEventListener() {}, removeEventListener() {}, closest() { return null; }, getContext() { return {}; },
  };
}
globalThis.window = { addEventListener() {} };
globalThis.document = { createElement: () => makeElement() };

function buildApp(circuit) {
  const app = new AppController({
    history: new History(), interaction: new Interaction(), catalog: gateCatalog(), theme: null,
    canvasEl: makeElement(), paletteEl: makeElement(), inspectorEl: makeElement(), codeEl: makeElement(), statusEl: makeElement(),
  });
  const status = [];
  app.onStatus((m) => status.push(m));
  if (circuit) app._setCircuit(circuit);
  return { app, status };
}

// A covers columns 0-2 on q0; Z follows at column 3.
const spanned = () => make(2, [col(box('A', 0, 1, true)), col(), col(), col(Z(0))]);

test('direct edits apply synchronously, select the result and report', () => {
  const { app, status } = buildApp(make(3, [col(H(0)), col(Z(1))]));
  deepStrictEqual(app.insertColumnAt(1), { conflict: false });
  strictEqual(app.currentCircuit.columns.length, 3);
  deepStrictEqual(app.getSelection().columns, [1]);
  strictEqual(status.at(-1), 'Inserted column 2.');
  deepStrictEqual(app.insertRowAt(3), { conflict: false });
  strictEqual(app.numQubits, 4);
  deepStrictEqual(app.getSelection().rows, [3]);
  deepStrictEqual(app.deleteRows(3, 3), { conflict: false });
  strictEqual(app.numQubits, 3);
  deepStrictEqual(app.deleteColumns(1, 1), { conflict: false });
  strictEqual(app.currentCircuit.columns.length, 2);
  ok(app.getSelection().isEmpty());
});

test('insertRowAt respects the qubit limit before planning', () => {
  const { app, status } = buildApp(make(2, []));
  app.getQubitLimitStatus = () => ({ allowed: false, maxQubits: 2 });
  strictEqual(app.insertRowAt(0).conflict, true);
  ok(status.at(-1).includes('exceeds browser limit'));
  strictEqual(app.numQubits, 2);
});

test('an obstructed edit without a resolver is restricted: nothing changes and the reason is the status', () => {
  const { app, status } = buildApp(spanned());
  const before = app.currentCircuit;
  const result = app.insertColumnAt(1);
  strictEqual(result.conflict, true);
  ok(typeof result.reason === 'string' && result.reason.includes("'A'"));
  strictEqual(status.at(-1), result.reason);
  strictEqual(app.currentCircuit, before);
  strictEqual(app.deleteColumns(5, 6).conflict, true, 'columns that exist only as a span tail are restricted too');
});

test('a plan with no surviving option is restricted even when a resolver exists', () => {
  const { app } = buildApp(make(1, [col(H(0))]));
  let asked = 0;
  app.setConflictResolver(() => { asked += 1; return 'x'; });
  strictEqual(app.deleteRows(0, 0).conflict, true);
  strictEqual(asked, 0);
});

test('the resolver sees validated options; its choice is applied', async () => {
  const { app, status } = buildApp(spanned());
  let seen = null;
  app.setConflictResolver((plan) => { seen = plan; return Promise.resolve('after'); });
  const pending = app.insertColumnAt(1);
  ok(pending instanceof Promise);
  deepStrictEqual(await pending, { conflict: false });
  deepStrictEqual(seen.options.map((o) => o.id), ['here', 'after', 'before']);
  strictEqual(app.currentCircuit.columns.length, 5);
  strictEqual(app.currentCircuit.columns[3].gates.length, 0, 'inserted after the span');
  deepStrictEqual(app.getSelection().columns, [3]);
  strictEqual(status.at(-1), 'Inserted column 4.');
});

test('a synchronous resolver answer works, and resolutions for delete / expand / collapse apply', async () => {
  const { app } = buildApp(spanned());
  app.setConflictResolver(() => 'keep');
  deepStrictEqual(await app.deleteColumns(1, 1), { conflict: false });
  deepStrictEqual(boxes(app.currentCircuit).map((b) => b.gate.expanded), [true]);
  const crowded = buildApp(make(2, [col(box('A', 0, 1)), col(Z(0), H(1))]));
  crowded.app.setConflictResolver(() => 'shift');
  await crowded.app.setBoxExpanded(0, 0, true);
  deepStrictEqual(boxes(crowded.app.currentCircuit).map((b) => b.gate.expanded), [true]);
  const shared = buildApp(make(2, [col(box('A', 0, 1, true), H(1)), col(), col()]));
  shared.app.setConflictResolver(() => 'isolate');
  await shared.app.toggleBoxExpanded(2, 0);
  deepStrictEqual(boxes(shared.app.currentCircuit).map((b) => [b.column, b.gate.expanded]), [[0, false]]);
});

test('cancelling (null, unknown id, or a failing resolver) changes nothing', async () => {
  for (const answer of [() => null, () => 'nope', () => { throw new Error('boom'); }, () => Promise.reject(new Error('boom'))]) {
    const { app, status } = buildApp(spanned());
    const before = app.currentCircuit;
    app.setConflictResolver(answer);
    const result = await app.insertColumnAt(1);
    strictEqual(result.conflict, true);
    strictEqual(app.currentCircuit, before);
    ok(status.at(-1).includes('cancelled; nothing changed.'));
  }
});

test('a circuit that changed while the dialog was open is not overwritten', async () => {
  const { app, status } = buildApp(spanned());
  app.setConflictResolver(() => {
    app.insertColumnAt(0);
    return Promise.resolve('after');
  });
  const result = await app.insertColumnAt(1);
  strictEqual(result.conflict, true);
  strictEqual(result.reason, 'circuit changed');
  strictEqual(app.currentCircuit.columns.length, 5, 'only the interleaved edit applied');
  ok(status.at(-1).includes('nothing changed'));
  app.setConflictResolver(null);
});

test('box queries, toggle, expand all and collapse all', async () => {
  const { app, status } = buildApp(make(2, [col(box('A', 0, 1)), col(box('B', 1, 1))]));
  strictEqual(app.hasSubcircuitBoxes(), true);
  strictEqual(app.gridExtent(), 2);
  strictEqual(app.boxAt(0, 1), null);
  deepStrictEqual(app.boxAt(0, 0).expanded, false);
  app.selectCellAt(1, 1);
  deepStrictEqual(app.selectedBox().gate.subcircuit, 'B');
  deepStrictEqual(app.setAllBoxesExpanded(true), { conflict: false });
  ok(boxes(app.currentCircuit).every((b) => b.gate.expanded));
  strictEqual(app.gridExtent(), 3);
  ok(status.at(-1).startsWith('Expanded 2 sub-circuits'));
  app.setSelection(Selection.ofCell(1, 1));
  strictEqual(app.selectedBox().expanded, true);
  deepStrictEqual(app.boxAt(2, 1).column, 1, 'a span cell resolves to the anchor');
  strictEqual(app.toggleBoxExpanded(2, 1).conflict, true, 'collapsing B inside the span of A needs a resolver');
  deepStrictEqual(app.setAllBoxesExpanded(false), { conflict: false });
  ok(boxes(app.currentCircuit).every((b) => !b.gate.expanded));
  deepStrictEqual(app.setAllBoxesExpanded(false), { conflict: false });
  ok(status.at(-1).includes('already collapsed'));
  strictEqual(app.toggleBoxExpanded(0, 1).conflict, true);
  app.clearSelection();
  strictEqual(app.selectedBox(), null);
  strictEqual(buildApp(make(1, [col(H(0))])).app.hasSubcircuitBoxes(), false);
});
