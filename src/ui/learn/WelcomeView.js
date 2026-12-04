// =============================================================================
// src/ui/learn/WelcomeView.js
// -----------------------------------------------------------------------------
// Content of the Welcome editor tab: New circuit (qubit chooser), Open example
// (top cards), Recent circuits, Walkthroughs, Keyboard shortcuts (generated from
// the command registry) and a persisted "Show on startup" checkbox. Everything
// it acts on is injected. DOM-only; rebuilt by render() each time it is shown.
// =============================================================================

import { exampleCard } from './exampleCard.js';

const QUICK_QUBITS = [1, 2, 3, 4, 5, 6, 7, 8];
const TOP_EXAMPLES = 6;
const MAX_RECENT = 6;

export function WelcomeView(root, deps) {
  const { doc = document, examples = [], recent = () => [], walkthroughs = () => [], shortcuts = () => [], store, newCircuit, openExample, openRecent, openWalkthrough = () => {} } = deps;

  const el = (tag, cls, text) => {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const button = (label, onClick, cls = '') => {
    const b = el('button', cls, label);
    b.addEventListener('click', onClick);
    return b;
  };
  const section = (title) => {
    const s = el('section', 'welcome-section');
    s.appendChild(el('h3', 'welcome-heading', title));
    root.appendChild(s);
    return s;
  };

  function newCircuitSection() {
    const s = section('New circuit');
    s.appendChild(el('div', 'small', 'How many qubits?'));
    const row = el('div', 'welcome-qubits');
    for (const n of QUICK_QUBITS) row.appendChild(button(String(n), () => { newCircuit(n); }, 'welcome-qubit'));
    s.appendChild(row);
    const custom = el('div', 'row');
    const input = el('input');
    input.type = 'number';
    input.value = '2';
    input.className = 'welcome-qubit-input';
    input.setAttribute('aria-label', 'Number of qubits');
    custom.appendChild(input);
    custom.appendChild(button('Create', () => {
      const n = Math.floor(Number(input.value));
      if (Number.isFinite(n) && n >= 1) newCircuit(n);
    }, 'selected'));
    s.appendChild(custom);
  }

  function examplesSection() {
    if (examples.length === 0) return;
    const s = section('Open example');
    const grid = el('div', 'examples-list');
    for (const example of examples.slice(0, TOP_EXAMPLES)) grid.appendChild(exampleCard(doc, example, openExample));
    s.appendChild(grid);
  }

  function recentSection() {
    const s = section('Recent circuits');
    const names = recent().slice(-MAX_RECENT).reverse();
    if (names.length === 0) s.appendChild(el('div', 'small', 'Circuits you save appear here.'));
    for (const name of names) s.appendChild(button(name, () => { openRecent(name); }, 'welcome-link'));
  }

  function walkthroughSection() {
    const s = section('Walkthroughs');
    const items = walkthroughs();
    if (items.length === 0) s.appendChild(el('div', 'small', 'Guided walkthroughs will appear here.'));
    for (const item of items) {
      const p = item.progress;
      const status = p && p.done ? ' (done)' : p && p.index > 0 ? ` (step ${p.index + 1} of ${p.total})` : '';
      const b = button(item.title + status, () => { openWalkthrough(item.id); }, 'welcome-link');
      b.title = item.description || item.title;
      s.appendChild(b);
    }
  }

  function shortcutSection() {
    const s = section('Keyboard shortcuts');
    for (const group of shortcuts()) {
      s.appendChild(el('div', 'welcome-group', group.category));
      for (const item of group.items) {
        const line = el('div', 'welcome-shortcut');
        line.appendChild(el('span', '', item.title));
        line.appendChild(el('kbd', '', item.keys));
        s.appendChild(line);
      }
    }
  }

  function startupToggle() {
    const label = el('label', 'welcome-startup');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = store.showOnStartup();
    box.addEventListener('change', () => { store.setShowOnStartup(box.checked === true); });
    label.appendChild(box);
    label.appendChild(el('span', '', ' Show Welcome on startup'));
    root.appendChild(label);
  }

  function render() {
    root.textContent = '';
    root.appendChild(el('h2', 'welcome-title', 'Welcome to SimQC'));
    root.appendChild(el('div', 'muted', 'Build a circuit, step through it, and watch the state change.'));
    newCircuitSection();
    examplesSection();
    recentSection();
    walkthroughSection();
    shortcutSection();
    startupToggle();
  }

  render();
  return { render };
}
