import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { initInspectorDebuggerView } from '../../../src/ui/panel/inspectorDebuggerView.js';

function makeElement() {
  const listeners = new Map();
  const children = [];
  const el = {
    textContent: '',
    className: '',
    style: {},
    dataset: {},
    value: '',
    id: '',
    innerHTML: '',
    attributes: {},
    children,
    appendChild(child) {
      children.push(child);
      el.innerHTML = children.map((c) => c.innerHTML || c.textContent || '').join('');
      return child;
    },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    removeEventListener() {},
    closest() {
      return null;
    },
    setAttribute(key, value) {
      el.attributes[key] = value;
      el[key] = value;
      if (key === 'id') {
        el.id = value;
        elements.set(value, el);
      }
    },
  };
  el.listeners = listeners;
  return el;
}

const elements = new Map();
globalThis.window = { addEventListener() {} };
globalThis.document = {
  createElement: () => makeElement(),
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, makeElement());
    return elements.get(id);
  },
};

function buildApp() {
  let stepped = 0;
  let simulated = 0;
  let seeked = null;
  let toggled = null;
  const app = {
    isDebuggerAtStart() { return true; },
    isDebuggerAtEnd() { return false; },
    setStatus() {},
    getTimelineMax() {
      return 3;
    },
    getDebuggerStep() {
      return stepped;
    },
    getDebuggerTotal() {
      return 3;
    },
    seekDebugger(col) {
      seeked = col;
    },
    stepDebugger() {
      stepped += 1;
    },
    stepPrevious() {
      stepped = Math.max(0, stepped - 1);
    },
    playPause() {},
    simulate() {
      simulated += 1;
      stepped = 3;
    },
    toggleBreakpoint(col) {
      toggled = col;
    },
    runToBreakpoint() {},
    runToPreviousBreakpoint() {},
    getBreakpointsWithStatus() {
      return [{ column: 0, active: true }];
    },
    getPredicateBreakpointIds() {
      return [];
    },
    isPredicateBreakpointEnabled() {
      return false;
    },
    addPredicateBreakpoint() {
      return true;
    },
    removePredicateBreakpoint() {
      return true;
    },
    setPredicateBreakpointEnabled() {
      return true;
    },
    clearPredicateBreakpoints() {},
    notify() {},
    draw() {},
    last() {
      return { stepped, simulated, seeked, toggled };
    },
  };
  return app;
}

test('initInspectorDebuggerView returns renderDebugger', () => {
  elements.clear();
  const inspectorEl = makeElement();
  const app = buildApp();
  const view = initInspectorDebuggerView(app, inspectorEl);
  ok(typeof view.renderDebugger === 'function', 'returns renderDebugger');
});

test('renderDebugger renders Debugger title and step readout', () => {
  elements.clear();
  const inspectorEl = makeElement();
  const app = buildApp();
  const view = initInspectorDebuggerView(app, inspectorEl);
  view.renderDebugger();
  ok(String(inspectorEl.innerHTML).includes('Debugger'), 'renders Debugger title');
  const stepCurrent = globalThis.document.getElementById('step-current');
  const stepTotal = globalThis.document.getElementById('step-total');
  strictEqual(String(stepCurrent.textContent), '0', 'stepCurrent shows debugger step');
  strictEqual(String(stepTotal.textContent), '3', 'stepTotal shows debugger total');
});

test('timeline-scrub input seeks debugger', () => {
  elements.clear();
  const inspectorEl = makeElement();
  const app = buildApp();
  const view = initInspectorDebuggerView(app, inspectorEl);
  view.renderDebugger();
  const timelineScrub = globalThis.document.getElementById('timeline-scrub');
  timelineScrub.value = '2';
  timelineScrub.listeners.get('input')[0]({ target: timelineScrub });
  strictEqual(app.last().seeked, 2, 'seekDebugger called with scrub value');
});

test('bp-step breakpoint input is present', () => {
  elements.clear();
  const inspectorEl = makeElement();
  const app = buildApp();
  const view = initInspectorDebuggerView(app, inspectorEl);
  view.renderDebugger();
  const bpInput = globalThis.document.getElementById('bp-step');
  strictEqual(String(bpInput.id), 'bp-step', 'bp-step input present');
});

test('renderDebugger builds once, reuses the DOM and disables transport at the ends', () => {
  elements.clear();
  const inspectorEl = makeElement();
  const app = buildApp();
  const view = initInspectorDebuggerView(app, inspectorEl);
  view.renderDebugger();
  const scrub = globalThis.document.getElementById('timeline-scrub');
  view.renderDebugger();
  strictEqual(globalThis.document.getElementById('timeline-scrub'), scrub, 'same slider element after re-render');
  const prev = inspectorEl.children[0].children[1].children.find((c) => c.textContent === 'Prev');
  const step = inspectorEl.children[0].children[1].children.find((c) => c.textContent === 'Step');
  strictEqual(prev.disabled, true, 'Prev disabled at start');
  strictEqual(step.disabled, false, 'Step enabled before the end');
});

export { initInspectorDebuggerView as inspectorDebuggerView };
