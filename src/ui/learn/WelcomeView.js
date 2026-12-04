// =============================================================================
// src/ui/learn/WelcomeView.js
// -----------------------------------------------------------------------------
// Content of the Welcome editor tab: New circuit (one qubit chooser), Open
// example (top cards, one sentence each), Recent circuits, Walkthroughs (one
// sentence each), Keyboard shortcuts (generated from the command registry) and a
// persisted "Show on startup" checkbox. Plain wording, no unexplained jargon. Everything
// it acts on is injected. DOM-only; rebuilt by render() each time it is shown.
// =============================================================================

import { exampleCard } from './exampleCard.js';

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
    s.appendChild(el('div', 'small', 'Choose how many qubits (quantum bits) to start with.'));
    const custom = el('div', 'row welcome-new');
    const input = el('input');
    input.type = 'number';
    input.min = '1';
    input.value = '2';
    input.className = 'welcome-qubit-input';
    input.setAttribute('aria-label', 'Number of qubits');
    input.title = 'Number of qubits, at least 1; the browser may cap larger circuits';
    custom.appendChild(input);
    const create = button('Create', () => {
      const n = Math.floor(Number(input.value));
      if (Number.isFinite(n) && n >= 1) newCircuit(n);
    }, 'selected');
    create.title = 'Start an empty circuit with this many qubits; asks to save or discard unsaved changes first';
    custom.appendChild(create);
    s.appendChild(custom);
  }

  function examplesSection() {
    if (examples.length === 0) return;
    const s = section('Open an example');
    s.appendChild(el('div', 'small', 'Start from a ready-made circuit.'));
    const grid = el('div', 'examples-list');
    for (const example of examples.slice(0, TOP_EXAMPLES)) grid.appendChild(exampleCard(doc, example, openExample, { compact: true }));
    s.appendChild(grid);
  }

  function recentSection() {
    const s = section('Recent circuits');
    const names = recent().slice(-MAX_RECENT).reverse();
    if (names.length === 0) s.appendChild(el('div', 'small', 'Circuits you save will be listed here.'));
    for (const name of names) {
      const link = button(name, () => { openRecent(name); }, 'welcome-link');
      link.title = `Open saved circuit "${name}"; asks to save or discard unsaved changes first`;
      s.appendChild(link);
    }
  }

  function walkthroughSection() {
    const s = section('Guided lessons');
    const items = walkthroughs();
    if (items.length === 0) s.appendChild(el('div', 'small', 'Guided lessons will be listed here.'));
    for (const item of items) {
      const p = item.progress;
      const status = p && p.done ? ' (done)' : p && p.index > 0 ? ` (step ${p.index + 1} of ${p.total})` : '';
      const b = button(item.title + status, () => { openWalkthrough(item.id); }, 'welcome-link');
      b.title = item.description || item.title;
      s.appendChild(b);
      if (item.description) s.appendChild(el('div', 'small welcome-blurb', item.description));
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
    label.title = 'Open this Welcome tab each time SimQC starts';
    label.appendChild(box);
    label.appendChild(el('span', '', ' Show Welcome on startup'));
    root.appendChild(label);
  }

  function render() {
    root.textContent = '';
    root.appendChild(el('h2', 'welcome-title', 'Welcome to SimQC'));
    root.appendChild(el('div', 'muted', 'Build a quantum circuit, run it one step at a time, and see what each step does.'));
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
