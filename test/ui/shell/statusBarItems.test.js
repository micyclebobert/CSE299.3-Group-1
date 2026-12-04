import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { statusBarItems, bitOrderHint, traceModeLabel } from '../../../src/ui/shell/statusBarItems.js';
import { MAX_DENSE_QUBITS } from '../../../src/sim/_limits.js';

test('bit-order hint lists the highest qubit first', () => {
  strictEqual(bitOrderHint(1), '|q0⟩');
  strictEqual(bitOrderHint(2), '|q1 q0⟩');
  strictEqual(bitOrderHint(3), '|q2 q1 q0⟩');
  strictEqual(bitOrderHint(7), '|q6 … q0⟩');
});

test('hover titles say what a click does', () => {
  const byId = Object.fromEntries(statusBarItems({ numQubits: 2, columns: 1, step: 0, total: 0 }).map((i) => [i.id, i]));
  ok(byId.qubits.title.includes('click to open the command palette'));
  ok(byId.trace.title.includes('click to open Breakpoints'));
});

test('trace mode flips to Ephemeral past the dense limit', () => {
  strictEqual(traceModeLabel(MAX_DENSE_QUBITS), 'Dense');
  strictEqual(traceModeLabel(MAX_DENSE_QUBITS + 1), 'Ephemeral');
});

test('items reflect the info and every item names a command', () => {
  const items = statusBarItems({ numQubits: 2, columns: 1, step: 1, total: 3, zoom: 1.2, theme: 'light', message: 'hi' });
  const text = Object.fromEntries(items.map((i) => [i.id, i.text]));
  deepStrictEqual(text, { qubits: '2 qubits', columns: '1 col', step: 'step 1/3', trace: 'Dense', bits: '|q1 q0⟩', zoom: '120%', ribbon: 'Ribbon: off', theme: 'Light', message: 'hi' });
  for (const item of items) ok(typeof item.command === 'string' && item.command.length > 0);
});

test('ribbon item shows the mode and cycles through its command', () => {
  const item = (ribbon) => statusBarItems({ numQubits: 1, ribbon }).find((i) => i.id === 'ribbon');
  strictEqual(item('probabilities').text, 'Ribbon: P(1)');
  strictEqual(item('bloch').text, 'Ribbon: Bloch');
  strictEqual(item('bloch').command, 'view.cycleRibbon');
});

test('message item only appears when there is a message', () => {
  strictEqual(statusBarItems({ numQubits: 1 }).some((i) => i.id === 'message'), false);
});

test('AI item appears when a label is given and checks the connection on click', () => {
  strictEqual(statusBarItems({ numQubits: 1 }).some((i) => i.id === 'ai'), false);
  const item = statusBarItems({ numQubits: 1, aiLabel: 'AI: offline', aiTitle: 'why' }).find((i) => i.id === 'ai');
  strictEqual(item.text, 'AI: offline');
  strictEqual(item.title, 'why');
  strictEqual(item.command, 'ai.refreshStatus');
});

test('step and trace items are omitted when the debugger leaf is absent', () => {
  const ids = (info) => statusBarItems(info).map((i) => i.id);
  strictEqual(ids({ numQubits: 2, hasDebugger: false }).includes('step'), false);
  strictEqual(ids({ numQubits: 2, hasDebugger: false }).includes('trace'), false);
  strictEqual(ids({ numQubits: 2, hasDebugger: true }).includes('step'), true);
});

test('size advisory adds a warning item right after the qubit count, and only when given', () => {
  strictEqual(statusBarItems({ numQubits: 2 }).some((i) => i.id === 'size'), false);
  const items = statusBarItems({ numQubits: 15, size: { label: '15 qubits · slow', detail: 'Above 14 qubits each simulation is slower.' } });
  const size = items.find((i) => i.id === 'size');
  strictEqual(size.text, '15 qubits · slow');
  ok(size.title.includes('Above 14 qubits'));
  strictEqual(size.warn, true);
  strictEqual(items[1].id, 'size');
});
