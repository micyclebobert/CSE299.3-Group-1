import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { readFileSync } from 'node:fs';
import { initInspectorTabsView } from '../../../src/ui/panel/_inspectorTabsView.js';

function source() {
  return readFileSync(new URL('../../../src/ui/panel/_inspectorTabsView.js', import.meta.url), 'utf8');
}

test('inspector-tabs-view exports initInspectorTabsView', () => {
  ok(/^export function initInspectorTabsView\(/m.test(source()), 'must export initInspectorTabsView');
});

test('state tab renders only the state; the shots tab renders the histogram at the current step', () => {
  let stateCalls = 0;
  let blochCalls = 0;
  let histogramCalls = 0;
  const boundaries = [];
  const app = { currentCircuit: {}, onInspector() {}, draw() {}, getCurrentStep: () => 3 };
  const tabStripEl = { addEventListener() {}, querySelectorAll() { return []; } };
  const inspectorContentEl = { textContent: '' };
  const view = initInspectorTabsView(app, tabStripEl, inspectorContentEl, {
    renderState() { stateCalls += 1; },
    renderBloch() { blochCalls += 1; },
    renderHistogram() { histogramCalls += 1; },
    setBoundary(b) { boundaries.push(b); },
  });
  view.renderInspector();
  strictEqual(stateCalls, 1, 'state tab renders state');
  strictEqual(histogramCalls, 0, 'state tab no longer renders the histogram');
  strictEqual(blochCalls, 0, 'state tab does not render bloch');
  view.setActiveTab('shots');
  view.renderInspector();
  strictEqual(histogramCalls, 1, 'shots tab renders the histogram');
  strictEqual(boundaries[0].step, 3, 'at the current debugger step');
  strictEqual(stateCalls, 1);
});

test('non-state tabs render Bloch, not histogram', () => {
  let histogramCalls = 0;
  let blochCalls = 0;
  const app = { currentCircuit: {}, onInspector() {}, draw() {} };
  const tabStripEl = { addEventListener() {}, querySelectorAll() { return []; } };
  const inspectorContentEl = { textContent: '' };
  const view = initInspectorTabsView(app, tabStripEl, inspectorContentEl, {
    renderState() {}, renderBloch() { blochCalls += 1; }, renderHistogram() { histogramCalls += 1; },
  });
  view.setActiveTab('bloch');
  view.renderInspector();
  strictEqual(view.getActiveTab(), 'bloch');
  strictEqual(blochCalls, 1);
  strictEqual(histogramCalls, 0, 'histogram not rendered under non-shots tab');
});

test('default active tab is state', () => {
  const app = { currentCircuit: {}, onInspector() {}, draw() {} };
  const tabStripEl = { addEventListener() {}, querySelectorAll() { return []; } };
  const inspectorContentEl = { textContent: '' };
  const view = initInspectorTabsView(app, tabStripEl, inspectorContentEl, {
    renderState() {}, renderBloch() {}, renderHistogram() {},
  });
  strictEqual(view.getActiveTab(), 'state', 'default active tab is state');
});

test('wires tab strip click and app.onInspector', () => {
  const src = source();
  ok(/tabStripEl\.addEventListener\('click'/.test(src), 'wires tab strip click');
  ok(/activeTab = tab\.dataset\.tab/.test(src), 'updates activeTab from dataset');
  ok(/app\.onInspector\(\(\) => \{ renderInspector\(\); \}\)/.test(src), 'registers app.onInspector');
});

test('renderInspector shows No state when no circuit', () => {
  const app = { currentCircuit: null, onInspector() {}, draw() {} };
  const tabStripEl = { addEventListener() {}, querySelectorAll() { return []; } };
  const inspectorContentEl = { textContent: '' };
  const view = initInspectorTabsView(app, tabStripEl, inspectorContentEl, {
    renderState() {}, renderBloch() {}, renderHistogram() {},
  });
  view.renderInspector();
  strictEqual(inspectorContentEl.textContent, 'No state yet.');
  ok(typeof view.getActiveTab === 'function', 'exposes getActiveTab');
  ok(typeof view.setActiveTab === 'function', 'exposes setActiveTab');
});

test('returns renderInspector, getActiveTab and setActiveTab', () => {
  const src = source();
  ok(/return \{ renderInspector, getActiveTab/.test(src), 'returns renderInspector and getActiveTab');
  ok(/setActiveTab: \(v\) => \{ activeTab = v; \}/.test(src), 'returns setActiveTab');
});

test('clicking the overflow "…" tab does not change the active inspector tab', () => {
  const app = { currentCircuit: {}, onInspector() {}, draw() {} };
  let handler = null;
  const tabStripEl = { addEventListener(type, fn) { if (type === 'click') handler = fn; }, querySelectorAll() { return []; } };
  const view = initInspectorTabsView(app, tabStripEl, { textContent: '' }, { renderState() {}, renderBloch() {} });
  const more = { dataset: { tab: 'more' }, classList: { contains: (c) => c === 'tab-more' } };
  handler({ target: { closest: () => more } });
  strictEqual(view.getActiveTab(), 'state');
});
