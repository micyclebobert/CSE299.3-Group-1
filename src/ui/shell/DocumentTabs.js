// =============================================================================
// src/ui/shell/DocumentTabs.js
// -----------------------------------------------------------------------------
// Editor tab strip above the canvas: Welcome + the current circuit (name and
// dirty dot). A subcircuit edit shows its parent as a frozen tab plus a
// breadcrumb and a back button; closing the child (or clicking the parent tab)
// returns to the parent. The back button is bound to the doc.back command by
// the shell. The tab strip itself reuses the shared Tabs behaviour.
// Single document model: only one circuit is live, parents are kept as JSON.
// DOM-only; the document, strip, welcome panel and library are injected.
// =============================================================================

import { Tabs } from './Tabs.js';
import { documentTabsModel, parseParentTab, WELCOME_TAB, DOC_TAB } from './documentTabsModel.js';

export function DocumentTabs(stripEl, { doc = document, library, breadcrumbEl = null, backEl = null, onActivate = () => {} } = {}) {
  const state = { welcomeOpen: true, active: DOC_TAB, stack: [] };
  let lastKey = '';

  const current = () => (library ? library.documentInfo() : { name: 'Untitled', dirty: false });
  const model = () => documentTabsModel({ ...state, current: current() });

  // Titles say what a click does: parent tabs return to that circuit (after the unsaved-work prompt).
  function tabTitle(tab) {
    if (tab.id === WELCOME_TAB) return 'Start page: new circuit, examples, recent circuits and walkthroughs';
    if (parseParentTab(tab.id) !== null) return `Parent circuit ${tab.label}: click to return to it (asks to save unsaved changes first)`;
    return tab.closable ? `Subcircuit ${tab.label} being edited` : `The circuit you are editing: ${tab.label}`;
  }

  function build(tab) {
    const btn = doc.createElement('button');
    btn.className = `tab${tab.active ? ' active' : ''}`;
    btn.dataset.tab = tab.id;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', tab.active ? 'true' : 'false');
    btn.setAttribute('tabindex', tab.active ? '0' : '-1');
    btn.setAttribute('aria-controls', tab.id === WELCOME_TAB ? 'tab-welcome' : 'editor-body');
    const label = doc.createElement('span');
    label.textContent = tab.label;
    btn.title = tabTitle(tab);
    btn.appendChild(label);
    if (tab.dirty) {
      const dot = doc.createElement('span');
      dot.className = 'tab-dirty';
      dot.textContent = '•';
      dot.title = 'Unsaved changes';
      btn.appendChild(dot);
    }
    if (tab.closable) {
      const close = doc.createElement('span');
      close.className = 'tab-close';
      close.dataset.close = tab.id;
      close.setAttribute('role', 'button');
      close.setAttribute('aria-label', `Close ${tab.label}`);
      close.title = tab.id === DOC_TAB ? `Close ${tab.label} and return to the parent circuit` : `Close ${tab.label}`;
      close.textContent = '×';
      btn.appendChild(close);
    }
    return btn;
  }

  function render(force = false) {
    const m = model();
    const key = JSON.stringify([m, state.active]);
    if (!force && key === lastKey) return;
    lastKey = key;
    stripEl.textContent = '';
    for (const tab of m.tabs) stripEl.appendChild(build(tab));
    if (breadcrumbEl) breadcrumbEl.textContent = m.breadcrumb;
    if (backEl) backEl.hidden = state.stack.length === 0;
    onActivate(state.active);
  }

  async function popTo(depth) {
    if (depth >= state.stack.length) return true;
    if (library && !(await library.guardUnsaved(`Leaving "${current().name}".`))) return false;
    const parent = state.stack[depth];
    if (library && !library.restore(parent)) return false;
    state.stack.length = depth;
    state.active = DOC_TAB;
    render(true);
    return true;
  }

  // Registered before Tabs so a close click never also activates the tab it sits in.
  stripEl.addEventListener('click', (ev) => {
    const close = ev.target.closest && ev.target.closest('.tab-close');
    if (!close) return;
    ev.stopImmediatePropagation();
    if (close.dataset.close === WELCOME_TAB) closeWelcome();
    else popTo(state.stack.length - 1);
  });

  // Arrow/Home/End keys move focus only: activating a parent tab leaves the circuit being edited (and may prompt).
  stripEl.addEventListener('keydown', (ev) => {
    const all = [...stripEl.querySelectorAll('.tab[data-tab]')];
    const at = all.findIndex((t) => t.classList.contains('active'));
    const step = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
    let next = null;
    if (all.length > 0) {
      if (ev.key === 'Home') next = all[0];
      else if (ev.key === 'End') next = all[all.length - 1];
      else if (step !== 0) next = all[(at + step + all.length) % all.length];
    }
    if (!next || parseParentTab(next.dataset.tab) === null) return;
    ev.stopImmediatePropagation();
    ev.preventDefault();
    if (typeof next.focus === 'function') next.focus();
  });

  const tabs = Tabs(stripEl, {
    doc,
    onShow: (id) => {
      const depth = parseParentTab(id);
      // Tabs flips the active class before the pop can be cancelled: redraw from the model when it fails.
      if (depth !== null) { popTo(depth).then((ok) => { if (!ok) render(true); }); return; }
      if (id === WELCOME_TAB || id === DOC_TAB) { state.active = id; render(true); }
    },
  });


  function openWelcome() { state.welcomeOpen = true; state.active = WELCOME_TAB; render(true); }

  function closeWelcome() {
    state.welcomeOpen = false;
    if (state.active === WELCOME_TAB) state.active = DOC_TAB;
    render(true);
  }

  function showDocument() { state.active = DOC_TAB; render(true); }

  // Called by the library: a subcircuit edit pushes its parent, any other swap clears the stack.
  function documentOpened(kind, parent) {
    if (kind === 'child' && parent) state.stack.push(parent);
    else state.stack.length = 0;
    state.active = DOC_TAB;
    render(true);
  }

  return {
    render, openWelcome, closeWelcome, showDocument, documentOpened, activate: tabs.activate,
    back: () => popTo(state.stack.length - 1),
    // The live parent stack (mutable entries): a definition change updates each entry's json.
    parents: () => state.stack,
    get depth() { return state.stack.length; },
    get active() { return state.active; },
    get welcomeOpen() { return state.welcomeOpen; },
  };
}
