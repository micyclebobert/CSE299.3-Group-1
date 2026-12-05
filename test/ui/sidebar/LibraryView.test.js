import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { LibraryView } from '../../../src/ui/sidebar/LibraryView.js';

function node(tag) {
  const listeners = {};
  return {
    tag, className: '', textContent: '', dataset: {}, children: [], attrs: {},
    appendChild(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(t, fn) { listeners[t] = fn; },
    click() { listeners.click?.(); },
    input() { listeners.input?.(); },
    set textContentReset(_) { this.children = []; },
  };
}
// textContent = '' clears children, like the DOM.
function el(tag) {
  const n = node(tag);
  let text = '';
  Object.defineProperty(n, 'textContent', { get: () => text, set: (v) => { text = v; if (v === '') n.children.length = 0; } });
  return n;
}
const doc = { createElement: el };
const walk = (n, out = []) => { out.push(n); n.children.forEach((c) => walk(c, out)); return out; };

function setup({ circuits = [], subs = [] } = {}) {
  const state = { circuits, subs, cb: null };
  const library = {
    listCircuits: () => state.circuits, listSubcircuits: () => state.subs, onChange: (cb) => { state.cb = cb; },
  };
  const runs = [];
  const root = el('div');
  const view = LibraryView(root, library, { doc, run: (id, ctx) => runs.push([id, ctx]) });
  return { state, runs, root, view };
}
const buttons = (root) => walk(root).filter((n) => n.tag === 'button');

test('lists saved circuits with name, qubits and date, and empty states for both lists', () => {
  const empty = setup();
  const text = walk(empty.root).map((n) => n.textContent).join('|');
  ok(text.includes('Circuits') && text.includes('Subcircuits'));
  ok(text.includes('No saved circuits'));
  ok(text.includes('No subcircuits'));
  const full = setup({ circuits: [{ name: 'Bell', qubits: 2, savedAt: Date.UTC(2026, 0, 2, 12) }], subs: [{ name: 'Oracle', qubits: 3 }] });
  const items = walk(full.root).filter((n) => n.className === 'library-item');
  strictEqual(items.length, 2);
  ok(items[0].children.some((c) => c.textContent.startsWith('2 qubits')));
  ok(items[1].children.some((c) => c.textContent === '3 qubits'));
});

test('every action runs a registered command with the item name', () => {
  const { runs, root } = setup({ circuits: [{ name: 'Bell', qubits: 2, savedAt: 1 }], subs: [{ name: 'Oracle', qubits: 1 }] });
  for (const b of buttons(root)) b.click();
  const ids = runs.map((r) => r[0]);
  for (const id of ['circuit.save', 'library.importSubcircuits', 'library.exportSubcircuits', 'library.openCircuit', 'library.renameCircuit', 'library.deleteCircuit', 'library.insertSubcircuit', 'library.editSubcircuit', 'library.deleteSubcircuit']) ok(ids.includes(id), id);
  deepStrictEqual(runs.find((r) => r[0] === 'library.renameCircuit')[1], { name: 'Bell' });
  deepStrictEqual(runs.find((r) => r[0] === 'library.deleteSubcircuit')[1], { name: 'Oracle' });
});

test('re-renders when the library changes', () => {
  const t = setup();
  t.state.circuits = [{ name: 'New', qubits: 1, savedAt: 0 }];
  t.state.cb();
  ok(walk(t.root).some((n) => n.dataset.name === 'New'));
});

test('search box filters circuits and subcircuits by name as you type', () => {
  const t = setup({ circuits: [{ name: 'Bell', qubits: 2, savedAt: 1 }, { name: 'GHZ', qubits: 3, savedAt: 1 }], subs: [{ name: 'Oracle', qubits: 2 }, { name: 'Bell pair', qubits: 2 }] });
  const search = walk(t.root).find((n) => n.className === 'library-search');
  ok(search, 'search input is rendered');
  strictEqual(search.type, 'search');
  const shownNames = () => walk(t.root).filter((n) => n.className === 'library-item').map((n) => n.dataset.name);
  deepStrictEqual(shownNames(), ['Bell', 'GHZ', 'Oracle', 'Bell pair']);
  search.value = 'BEL';
  search.input();
  deepStrictEqual(shownNames(), ['Bell', 'Bell pair']);
  search.value = 'zzz';
  search.input();
  deepStrictEqual(shownNames(), []);
  ok(walk(t.root).some((n) => n.textContent === 'No saved circuit matches "zzz".'));
  ok(walk(t.root).some((n) => n.textContent === 'No subcircuit matches "zzz".'));
  search.value = '';
  search.input();
  strictEqual(shownNames().length, 4);
});

test('a search that matches nothing in one list keeps the other list intact', () => {
  const t = setup({ circuits: [{ name: 'Bell', qubits: 2, savedAt: 1 }], subs: [{ name: 'Oracle', qubits: 2 }] });
  const search = walk(t.root).find((n) => n.className === 'library-search');
  search.value = 'oracle';
  search.input();
  ok(walk(t.root).some((n) => n.textContent === 'No saved circuit matches "oracle".'));
  ok(walk(t.root).some((n) => n.dataset.name === 'Oracle'));
  ok(!walk(t.root).some((n) => n.dataset.name === 'Bell'));
});

test('buttons carry accessible names that include the item', () => {
  const { root } = setup({ circuits: [{ name: 'Bell', qubits: 2, savedAt: 1 }] });
  ok(buttons(root).some((b) => b.attrs['aria-label'] === 'Delete Bell'));
});
