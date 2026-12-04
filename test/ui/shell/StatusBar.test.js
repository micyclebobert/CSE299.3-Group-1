import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { StatusBar } from '../../../src/ui/shell/StatusBar.js';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';

function node() {
  return {
    dataset: {}, children: [], handlers: {}, text: '',
    set textContent(v) { this.text = v; if (v === '') this.children = []; },
    get textContent() { return this.text; },
    addEventListener(t, fn) { this.handlers[t] = fn; },
    appendChild(c) { this.children.push(c); },
  };
}

test('update rebuilds only on change and clicks run the item command', () => {
  const ran = [];
  const reg = new CommandRegistry();
  for (const id of ['palette.open', 'debug.step', 'view.tab.breakpoints', 'view.tab.state', 'view.zoomReset', 'view.toggleTheme']) {
    reg.register({ id, run: () => { ran.push(id); } });
  }
  const el = node();
  let info = { numQubits: 2, columns: 0, step: 0, total: 0 };
  const bar = StatusBar(el, reg, () => info, { doc: { createElement: node } });
  strictEqual(bar.update(), true);
  strictEqual(bar.update(), false, 'unchanged model is not rebuilt');
  info = { ...info, step: 2, total: 4 };
  strictEqual(bar.update(), true);
  const stepBtn = el.children.find((c) => c.dataset.item === 'step');
  strictEqual(stepBtn.textContent, 'step 2/4');
  el.handlers.click({ target: { closest: () => stepBtn } });
  el.handlers.click({ target: { closest: () => null } });
  deepStrictEqual(ran, ['debug.step']);
});

test('items whose command is unregistered are ignored on click', () => {
  const el = node();
  const bar = StatusBar(el, new CommandRegistry(), () => ({ numQubits: 1 }), { doc: { createElement: node } });
  bar.update();
  el.handlers.click({ target: { closest: () => el.children[0] } });
});

test('warning items get the warning class', () => {
  const reg = new CommandRegistry();
  const el = node();
  const info = { numQubits: 15, size: { label: '15 qubits · slow', detail: 'd' } };
  StatusBar(el, reg, () => info, { doc: { createElement: node } }).update();
  const size = el.children.find((c) => c.dataset.item === 'size');
  deepStrictEqual(size.className, 'statusbar-item statusbar-warn');
});
