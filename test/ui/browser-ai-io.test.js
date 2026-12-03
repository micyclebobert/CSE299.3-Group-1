import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { AppController } from '../../src/ui/AppController.js';
import { History } from '../../src/state/History.js';
import { Interaction } from '../../src/editor/Interaction.js';
import { gateCatalog } from '../../src/editor/gatePalette.js';
import { Debugger } from '../../src/debugger/Debugger.js';
import { DebuggerUI } from '../../src/debugger/DebuggerUI.js';
import { Serializer } from '../../src/circuit/Serializer.js';
import { Cache } from '../../src/ai/Cache.js';
import { SparseSummary } from '../../src/ai/SparseSummary.js';
import { initAIExplainerView } from '../../src/ui/aiExplainerView.js';
import { initAIBuilderView } from '../../src/ui/aiBuilderView.js';
import { initIOAnalyzerView } from '../../src/ui/ioAnalyzerView.js';
import '../../src/main.js';
function makeElement() {
  const listeners = new Map();
  const el = {
    textContent: '', className: '', style: {}, dataset: {}, value: '',
    innerHTML: '', disabled: false, id: '',
    appendChild(child) { return child; },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    removeEventListener() {}, closest() { return null; }, getContext() { return {}; },
  };
  el.listeners = listeners;
  return el;
}
const windowListeners = new Map();
globalThis.window = {
  addEventListener(type, listener) {
    if (!windowListeners.has(type)) windowListeners.set(type, []);
    windowListeners.get(type).push(listener);
  },
};
globalThis.document = {
  createElement: () => makeElement(),
  getElementById() { return null; },
};
class MockInspector {
  constructor(stepTrace) {
    this._stepTrace = stepTrace;
    this.renderCalls = 0;
    this.tab = 'state';
    this.render = () => { this.renderCalls += 1; };
    this.showStateTab = () => { this.tab = 'state'; };
    this.showBlochTab = () => { this.tab = 'bloch'; };
    this.purity = { linearEntropy: () => 0 };
    this.bloch = { vector: () => ({ x: 0, y: 0, z: 0 }) };
  }
  probabilities() { return new Float64Array(4); }
  ketLabels() { return ['|0>', '|1>', '|2>', '|3>']; }
}
class MockAIBuilderUI {
  constructor({ numQubits }) {
    this.numQubits = numQubits;
    this.status = 'idle';
    this.circuit = null;
    this._onChange = () => {};
  }
  setPrompt() {}
  setNumQubits() {}
  onChange(cb) { this._onChange = cb; }
  async build() {
    this.status = 'ok';
    this.circuit = Serializer.fromJson(JSON.stringify({
      format: 'simqc-circuit', version: 1, bitOrder: 'little-endian', numQubits: 2,
      columns: [[{ gate: 'H', target: 0 }], [{ gate: 'CNOT', target: 1, controls: [{ row: 0, on: true }] }]],
    }));
  }
}
class MockIOAnalyzerUI {
  constructor({ numQubits }) {
    this.numQubits = numQubits;
    this.status = 'idle';
    this._onChange = () => {};
  }
  setNumQubits() {}
  setInputRows() {}
  setOutputRows() {}
  onChange(cb) { this._onChange = cb; }
  analyze() {
    this.status = 'ok';
    this._onChange({
      status: 'ok',
      analysis: {
        inputAffectedColumns: [0], outputAffectedColumns: [1], touchedColumns: [0, 1],
        causalChain: [], summary: 'analysis',
      },
    });
  }
}
function buildApp() {
  const canvasEl = makeElement();
  const paletteEl = makeElement();
  const inspectorEl = makeElement();
  const codeEl = makeElement();
  codeEl.value = '';
  const interaction = new Interaction();
  let renderCbCalls = 0;
  let inspectorCbCalls = 0;
  let codeCbCalls = 0;
  const app = new AppController({
    history: new History(),
    interaction,
    catalog: gateCatalog(),
    theme: null,
    Inspector: MockInspector,
    Debugger,
    DebuggerUI,
    AIBuilderUI: MockAIBuilderUI,
    IOAnalyzerUI: MockIOAnalyzerUI,
    canvasEl, paletteEl, inspectorEl, codeEl,
    cache: new Cache(),
  });
  app.onRender(() => { renderCbCalls += 1; });
  app.onInspector(() => { inspectorCbCalls += 1; app._inspector.render(); });
  app.onCode(() => { codeCbCalls += 1; });
  return {
    app, canvasEl, paletteEl, inspectorEl, codeEl, interaction,
    get renderCbCalls() { return renderCbCalls; },
    get inspectorCbCalls() { return inspectorCbCalls; },
    get codeCbCalls() { return codeCbCalls; },
    get inspectorRenderCalls() { return app._inspector ? app._inspector.renderCalls : 0; },
  };
}
test('ai workflows: explainer handler, builder build flow, state boundary, cache hit/miss', async () => {
  const ctx = buildApp();
  const { app } = ctx;
  app.placeGateAt(0, 0, 'H');
  const aiOutput = makeElement();
  let explained = false;
  let seenIdentity = null;
  class MockAIExplainer {
    async explain(instructions, summaries, numQubits, options) {
      explained = true;
      seenIdentity = options.stateIdentity;
      return 'explanation text';
    }
  }
  globalThis.document.getElementById = (id) => id === 'btn-explain' ? aiOutput : null;
  initAIExplainerView(app, aiOutput, MockAIExplainer, SparseSummary, new Cache());
  ok(aiOutput.listeners.get('click'));
  await aiOutput.listeners.get('click')[0]();
  ok(explained);
  ok(seenIdentity !== null);
  globalThis.document.getElementById = () => null;
  const builderOutput = makeElement();
  const codeEl = makeElement();
  codeEl.value = '';
  const btnBuild = makeElement();
  globalThis.document.getElementById = (id) => id === 'btn-build' ? btnBuild : null;
  initAIBuilderView(app, { value: 'Bell' }, builderOutput, codeEl, () => {});
  ok(btnBuild.listeners.get('click'));
  await btnBuild.listeners.get('click')[0]();
  strictEqual(app.aiBuilder.status, 'ok');
  strictEqual(app.currentCircuit.columns.length, 2);
  strictEqual(codeEl.value, app.serialize());
  globalThis.document.getElementById = () => null;
  const cache = new Cache();
  const key = Cache.computeKey(app.serialize());
  strictEqual(cache.has(key), false);
  strictEqual(cache.get(key), undefined);
  cache.set(key, 'cached explanation');
  strictEqual(cache.get(key), 'cached explanation');
  strictEqual(cache.has(key), true);
});
test('io analysis: analyze button handler, row selection, analysis result', () => {
  const ctx = buildApp();
  const { app } = ctx;
  app.placeGateAt(0, 0, 'H');
  const ioInputRow = makeElement();
  ioInputRow.value = '0';
  const ioOutputRow = makeElement();
  ioOutputRow.value = '1';
  const ioOutput = makeElement();
  const btnAnalyze = makeElement();
  globalThis.document.getElementById = (id) => id === 'btn-analyze' ? btnAnalyze : null;
  initIOAnalyzerView(app, ioInputRow, ioOutputRow, ioOutput);
  ok(btnAnalyze.listeners.get('click'));
  btnAnalyze.listeners.get('click')[0]();
  strictEqual(app.ioAnalyzer.status, 'ok');
  ok(ioOutput.textContent.includes('Input rows affected'));
  globalThis.document.getElementById = () => null;
});
