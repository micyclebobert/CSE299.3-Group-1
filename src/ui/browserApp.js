import { AppController } from './AppController.js';
import { theme, themeCssVariables, panelModel, history, interaction, catalog, Inspector, Debugger, DebuggerUI, AIBuilderUI, IOAnalyzerUI, AIExplainer, SparseSummary, cache } from '../main.js';
import { PANEL_LEFT, PANEL_MAIN, PANEL_RIGHT, PANEL_BOTTOM } from './panels.js';
import { initCanvasRenderer } from './canvasRenderer.js';
import { initInspectorTabsView } from './inspectorTabsView.js';
import { initInspectorStateView } from './inspectorStateView.js';
import { initInspectorBlochView } from './inspectorBlochView.js';
import { initInspectorHistogramView } from './inspectorHistogramView.js';
import { initDebuggerView } from './debuggerView.js';
import { initPlacementView } from './placementView.js';
import { initPanelView } from './panelView.js';
import { initTabStrips } from './browser-ui-tabs.js';
import { initCanvasInteraction } from './browser-ui-canvas.js';
import { initIOAnalyzer } from './browser-ui-io.js';
import { initAIViews } from './browser-ui-ai.js';
import { initStorageAndHash } from './browser-ui-storage.js';

// ---------------------------------------------------------------------------
// browserApp — slim DOM orchestrator for the SimQC browser shell.
// Creates the AppController and wires the split UI modules together.
// DOM-only; single named export. Invoked from index.html via browserApp().
// ---------------------------------------------------------------------------

export function browserApp() {
  for (const [name, value] of Object.entries(themeCssVariables)) {
    document.documentElement.style.setProperty(name, value);
  }

  const canvas = document.getElementById('circuit');
  const ctx = canvas && canvas.getContext('2d');

  const app = new AppController({
    history, interaction, catalog, theme: theme, Inspector,
    Debugger, DebuggerUI,
    AIBuilderUI, IOAnalyzerUI,
    cache,
    canvasEl: canvas,
    paletteEl: document.getElementById('gate-palette'),
    inspectorEl: document.getElementById('inspector-content'),
    codeEl: document.getElementById('code-view'),
    statusEl: document.getElementById('status'),
  });

  const inspectorEl = document.getElementById('inspector-content');
  const tabStripEl = document.getElementById('tab-strip');

  const viewRefs = {
    renderInspector: () => {},
    updateDebugStep: () => {},
  };

  if (inspectorEl && tabStripEl) {
    const stateView = initInspectorStateView(app, inspectorEl);
    const blochView = initInspectorBlochView(app, inspectorEl);
    const histogramView = initInspectorHistogramView(app, inspectorEl);
    viewRefs.histogramView = histogramView;
    const tabsView = initInspectorTabsView(app, tabStripEl, inspectorEl, {
      renderState: stateView.renderState,
      renderBloch: blochView.renderBloch,
      renderHistogram: histogramView.renderShots,
      setBoundary: histogramView.setBoundary,
    });
    viewRefs.renderInspector = tabsView.renderInspector;
  }

  const stepCurrentEl = document.getElementById('step-current');
  const stepTotalEl = document.getElementById('step-total');
  const breakpointListEl = document.getElementById('breakpoint-list');

  if (Debugger && DebuggerUI && stepCurrentEl && stepTotalEl && breakpointListEl) {
    const { updateDebugStep: u } = initDebuggerView(app, stepCurrentEl, stepTotalEl, breakpointListEl);
    viewRefs.updateDebugStep = u;
  }

  app.onInspector(() => { if (viewRefs.histogramView) { viewRefs.histogramView.setBoundary({ step: app.getCurrentStep() }); } viewRefs.renderInspector(); viewRefs.updateDebugStep(); });

  if (canvas && ctx) {
    initCanvasRenderer(app, canvas, ctx);
  }

  const codeEl = document.getElementById('code-view');

  const storage = initStorageAndHash(app, codeEl);

  if (codeEl) {
    app.onCode(() => { codeEl.value = app.serialize(); });

    codeEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault();
        const result = app.deserialize(codeEl.value);
        if (result.ok) {
          app.draw();
          app.notify();
          storage.setShareUrl(app);
          storage.setExportCode(app);
        } else {
          app.setStatus('Invalid JSON: ' + result.error);
        }
      }
    });

    codeEl.addEventListener('input', () => {
      try {
        JSON.parse(codeEl.value);
        app.setStatus('Valid JSON.');
      } catch {
        app.setStatus('Invalid JSON — fix before applying.');
      }
    });
  }

  const aiOutputEl = document.getElementById('ai-output');
  const aiPromptEl = document.getElementById('ai-prompt');
  const builderOutputEl = document.getElementById('builder-output');
  const builderConfirmEl = document.getElementById('builder-confirm');
  initAIViews(app, aiOutputEl, aiPromptEl, builderOutputEl, builderConfirmEl, codeEl, viewRefs.renderInspector, AIExplainer, SparseSummary, cache);

  const ioInputRowEl = document.getElementById('io-input-row');
  const ioOutputRowEl = document.getElementById('io-output-row');
  const ioOutputEl = document.getElementById('io-output');
  initIOAnalyzer(app, ioInputRowEl, ioOutputRowEl, ioOutputEl);

  function updatePaletteSelection() {
    const paletteEl = document.getElementById('gate-palette');
    const selected = app.getSelectedEntry();
    const selectedName = selected ? selected.name : null;
    if (!paletteEl) return;
    for (const btn of paletteEl.querySelectorAll('button[data-name]')) {
      btn.classList.toggle('selected', btn.dataset.name === selectedName);
    }
  }

  function viewportForApp() {
    const rect = (document.getElementById('app') || {}).getBoundingClientRect || {};
    const w = rect.width || 1200;
    const h = rect.height || 800;
    return { x: 0, y: 0, w, h };
  }

  const BREAKPOINT_MAX = 900;
  const narrowMQ = typeof window.matchMedia === 'function' ? window.matchMedia(`(max-width: ${BREAKPOINT_MAX}px)`) : { matches: false, addEventListener() {}, removeEventListener() {} };

  function applyLayout() {
    const appEl = document.getElementById('app');
    if (!appEl) return;
    const vp = viewportForApp();
    const isNarrow = narrowMQ.matches;
    if (isNarrow) {
      appEl.style.gridTemplateColumns = '';
      appEl.style.gridTemplateRows = '';
    } else {
      const layout = panelModel.applyLayoutRects(vp);
      appEl.style.gridTemplateColumns = layout.gridTemplateColumns;
      appEl.style.gridTemplateRows = layout.gridTemplateRows;
    }
    for (const id of [PANEL_LEFT, PANEL_MAIN, PANEL_RIGHT, PANEL_BOTTOM]) {
      const panel = document.getElementById('panel-' + id);
      const region = panelModel.getRegion(id);
      if (panel && region) {
        panel.style.display = region.visible ? 'flex' : 'none';
      }
    }
    app.draw();
  }

  function onPlace() {
    viewRefs.renderInspector();
    viewRefs.updateDebugStep();
    storage.setShareUrl(app);
    storage.setExportCode(app);
    updatePaletteSelection();
  }

  initPlacementView(app, canvas, interaction, { onPlace });

  initPanelView(panelModel);

  initTabStrips(['code-ai-tab-strip', 'tab-strip'], (target) => {
    if (target === 'share-url') storage.setShareUrl(app);
    if (target === 'exported-code') storage.setExportCode(app);
  });

  initCanvasInteraction(app, canvas, interaction);

  const btnSimulate = document.getElementById('btn-simulate');
  const btnReset = document.getElementById('btn-reset');
  const btnUndo = document.getElementById('btn-undo');
  const btnRedo = document.getElementById('btn-redo');

  const refresh = () => {
    app.draw();
    viewRefs.renderInspector();
    viewRefs.updateDebugStep();
    storage.setShareUrl(app);
    storage.setExportCode(app);
  };

  if (btnSimulate) {
    btnSimulate.addEventListener('click', () => { app.simulate(); refresh(); });
  }
  if (btnReset) {
    btnReset.addEventListener('click', () => { app.reset(); refresh(); });
  }
  if (btnUndo) {
    btnUndo.addEventListener('click', () => { app.undo(); refresh(); });
  }
  if (btnRedo) {
    btnRedo.addEventListener('click', () => { app.redo(); refresh(); });
  }

  const shotsInput = document.getElementById('shots-input');
  if (shotsInput) {
    shotsInput.addEventListener('change', (ev) => {
      const shots = Number(ev.target.value);
      if (!Number.isFinite(shots) || shots < 1) {
        app.setStatus(`Invalid shots value "${ev.target.value}". Keeping ${app.shots}.`);
        return;
      }
      app.setShots(Math.floor(shots));
    });
  }

  const btnSample = document.getElementById('btn-sample');
  if (btnSample) {
    btnSample.addEventListener('click', () => { app.simulate(); });
  }

  const paletteEl = document.getElementById('gate-palette');
  if (paletteEl) {
    paletteEl.addEventListener('click', () => { updatePaletteSelection(); });
  }

  for (const btn of document.querySelectorAll('.panel-toggle')) {
    btn.addEventListener('click', () => {
      setTimeout(() => { applyLayout(); updatePaletteSelection(); }, 0);
    });
  }

  const panelTabs = [PANEL_LEFT, PANEL_MAIN, PANEL_RIGHT, PANEL_BOTTOM];
  for (const id of panelTabs) {
    const tab = document.getElementById('tab-' + id);
    if (tab) {
      tab.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          const toggle = document.querySelector('button[data-toggle="' + id + '"]');
          if (toggle) toggle.click();
        }
      });
    }
  }

  window.addEventListener('resize', () => { applyLayout(); });

  narrowMQ.addEventListener('change', () => { applyLayout(); });

  app.draw();
  if (codeEl) { codeEl.value = app.serialize(); }
  storage.setShareUrl(app);
  storage.setExportCode(app);
  applyLayout();
  updatePaletteSelection();
}
