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
import { initGateControls } from './browser-ui-gate-controls.js';
import { initDebuggerPredicates } from './browser-ui-debugger-predicates.js';
import { initSubcircuits } from './browser-ui-subcircuits.js';
import { appControllerShots } from './app-controller-shots.js';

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

  const gatePropsEl = document.getElementById('gate-properties');
  const gateControls = initGateControls(app, gatePropsEl);

  const predicateContainerEl = document.getElementById('bp-predicates');
  const debuggerPredicates = initDebuggerPredicates(app, predicateContainerEl);

  const paletteEl2 = document.getElementById('gate-palette');
  initSubcircuits(app, paletteEl2);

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
  initAIViews(app, aiOutputEl, aiPromptEl, builderOutputEl, builderConfirmEl, codeEl, viewRefs.renderInspector, AIExplainer, SparseSummary, cache, storage.setExportCode);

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

  const COLLAPSED_SIZE = 28;
  const COLLAPSIBLE = new Set([PANEL_LEFT, PANEL_RIGHT, PANEL_BOTTOM]);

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
      const leftRegion = panelModel.getRegion(PANEL_LEFT);
      const rightRegion = panelModel.getRegion(PANEL_RIGHT);
      const bottomRegion = panelModel.getRegion(PANEL_BOTTOM);
      const leftW = (leftRegion && leftRegion.visible) ? layout.leftW : COLLAPSED_SIZE;
      const rightW = (rightRegion && rightRegion.visible) ? layout.rightW : COLLAPSED_SIZE;
      const bottomH = (bottomRegion && bottomRegion.visible) ? layout.bottomH : COLLAPSED_SIZE;
      const mainW = Math.max(0, vp.w - leftW - rightW);
      const mainH = Math.max(0, vp.h - bottomH);
      appEl.style.gridTemplateColumns = `${leftW}px ${mainW > 0 ? '1fr' : '0px'} ${rightW}px`;
      appEl.style.gridTemplateRows = `${mainH > 0 ? '1fr' : '0px'} ${bottomH}px`;
    }
    for (const id of [PANEL_LEFT, PANEL_MAIN, PANEL_RIGHT, PANEL_BOTTOM]) {
      const panel = document.getElementById('panel-' + id);
      const region = panelModel.getRegion(id);
      if (panel && region) {
        panel.style.display = 'flex';
        if (region.visible || !COLLAPSIBLE.has(id)) {
          panel.classList.remove('collapsed');
        } else {
          panel.classList.add('collapsed');
        }
      }
    }
    app.draw();
    positionResizeHandles();
  }

  function positionResizeHandles() {
    const vp = viewportForApp();
    const leftRegion = panelModel.getRegion(PANEL_LEFT);
    const rightRegion = panelModel.getRegion(PANEL_RIGHT);
    const bottomRegion = panelModel.getRegion(PANEL_BOTTOM);
    const leftW = (leftRegion && leftRegion.visible) ? leftRegion.rect.w : COLLAPSED_SIZE;
    const rightW = (rightRegion && rightRegion.visible) ? rightRegion.rect.w : COLLAPSED_SIZE;
    const bottomH = (bottomRegion && bottomRegion.visible) ? bottomRegion.rect.h : COLLAPSED_SIZE;

    const lh = document.getElementById('resize-left-main');
    if (lh) {
      lh.style.left = (leftW > 0) ? leftW + 'px' : '-4px';
      lh.style.display = (leftW > 0) ? '' : 'none';
    }
    const rh = document.getElementById('resize-main-right');
    if (rh) {
      rh.style.right = (rightW > 0) ? rightW + 'px' : '-4px';
      rh.style.display = (rightW > 0) ? '' : 'none';
    }
    const bh = document.getElementById('resize-main-bottom');
    if (bh) {
      bh.style.bottom = (bottomH > 0) ? bottomH + 'px' : '-4px';
      bh.style.left = (leftW > 0) ? leftW + 'px' : '0';
      bh.style.right = (rightW > 0) ? rightW + 'px' : '0';
      bh.style.display = (bottomH > 0) ? '' : 'none';
    }
  }

  function onPlace() {
    viewRefs.renderInspector();
    viewRefs.updateDebugStep();
    storage.setShareUrl(app);
    storage.setExportCode(app);
    updatePaletteSelection();
    if (gateControls) gateControls.refresh();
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

  const btnStepPrev = document.getElementById('btn-step-prev');
  const btnPlayPause = document.getElementById('btn-play-pause');
  const btnRunToPrevBp = document.getElementById('btn-run-to-prev-bp');

  if (btnStepPrev) {
    btnStepPrev.addEventListener('click', () => { app.stepPrevious(); refresh(); });
  }
  if (btnPlayPause) {
    btnPlayPause.addEventListener('click', () => { app.playPause(); refresh(); });
  }
  if (btnRunToPrevBp) {
    btnRunToPrevBp.addEventListener('click', () => { app.runToPreviousBreakpoint(); refresh(); });
  }

  const btnAddRow = document.getElementById('btn-add-row');
  const btnRemoveRow = document.getElementById('btn-remove-row');
  const btnAddCol = document.getElementById('btn-add-col');
  const btnRemoveCol = document.getElementById('btn-remove-col');
  const btnClear = document.getElementById('btn-clear');
  const btnNewCircuit = document.getElementById('btn-new-circuit');

  if (btnAddRow) {
    btnAddRow.addEventListener('click', () => { const r = app.addQubitRow(); if (!r.conflict) refresh(); });
  }
  if (btnRemoveRow) {
    btnRemoveRow.addEventListener('click', () => {
      const n = app.numQubits;
      if (n <= 1) { app.setStatus('Cannot remove the last qubit row.'); return; }
      const r = app.removeQubitRow(n - 1);
      if (!r.conflict) refresh();
    });
  }
  if (btnAddCol) {
    btnAddCol.addEventListener('click', () => { app.addColumn(); refresh(); });
  }
  if (btnRemoveCol) {
    btnRemoveCol.addEventListener('click', () => {
      const cols = app.currentCircuit ? app.currentCircuit.columns.length : 0;
      if (cols <= 0) { app.setStatus('No columns to remove.'); return; }
      const r = app.removeColumn(cols - 1);
      if (!r.conflict) refresh();
    });
  }
  if (btnClear) {
    btnClear.addEventListener('click', () => { app.clearCircuit(); refresh(); });
  }
  if (btnNewCircuit) {
    btnNewCircuit.addEventListener('click', () => {
      const n = app.numQubits || 2;
      app.newCircuit(n);
      refresh();
    });
  }

  const shotsInput = document.getElementById('shots-input');
  if (shotsInput) {
    shotsInput.addEventListener('change', (ev) => {
      const shots = Number(ev.target.value);
      if (!Number.isFinite(shots) || shots < 1) {
        app.setStatus(`Invalid shots value "${ev.target.value}". Keeping ${app.shots}.`);
        return;
      }
      const floored = Math.floor(shots);
      if (!Number.isInteger(floored) || floored < 1) {
        app.setStatus(`Invalid shots value "${ev.target.value}". Keeping ${app.shots}.`);
        return;
      }
      if (floored > appControllerShots.MAX_SHOTS) {
        app.setStatus(`Shots value ${floored} exceeds upper bound ${appControllerShots.MAX_SHOTS}. Keeping ${app.shots}.`);
        return;
      }
      app.setShots(floored);
    });
  }

  const btnSample = document.getElementById('btn-sample');
  if (btnSample) {
    btnSample.addEventListener('click', () => { app.simulate(); });
  }

  const paletteEl = document.getElementById('gate-palette');
  if (paletteEl) {
    paletteEl.addEventListener('click', () => { updatePaletteSelection(); if (gateControls) gateControls.refresh(); });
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

  const btnLayoutSave = document.getElementById('btn-layout-save');
  const btnLayoutLoad = document.getElementById('btn-layout-load');
  if (btnLayoutSave) {
    btnLayoutSave.addEventListener('click', () => {
      try {
        const layout = panelModel.saveLayout();
        localStorage.setItem('simqc-layout-v1', JSON.stringify(layout));
        app.setStatus('Layout saved to localStorage.');
      } catch (err) {
        app.setStatus('Layout save failed: ' + err.message);
      }
    });
  }
  if (btnLayoutLoad) {
    btnLayoutLoad.addEventListener('click', () => {
      try {
        const raw = localStorage.getItem('simqc-layout-v1');
        if (!raw) { app.setStatus('No saved layout in localStorage.'); return; }
        const layout = JSON.parse(raw);
        panelModel.loadLayout(layout);
        app.setStatus('Layout loaded from localStorage.');
      } catch (err) {
        app.setStatus('Layout load failed: ' + err.message);
      }
    });
  }

  const resizeHandle = document.getElementById('resize-left-main');
  let resizeStartX = 0, resizeStartWidth = 0;
  if (resizeHandle) {
    resizeHandle.addEventListener('pointerdown', (ev) => {
      resizeStartX = ev.clientX;
      const leftRegion = panelModel.getRegion('left');
      resizeStartWidth = leftRegion ? leftRegion.rect.w : 260;
      resizeHandle.setPointerCapture(ev.pointerId);
    });
    window.addEventListener('pointermove', (ev) => {
      if (!resizeStartX) return;
      const dx = ev.clientX - resizeStartX;
      const newWidth = Math.max(120, Math.min(500, resizeStartWidth + dx));
      panelModel.resizeRegion('left', { width: newWidth });
      applyLayout();
      viewRefs.renderInspector();
    });
    window.addEventListener('pointerup', () => {
      resizeStartX = 0;
      resizeHandle.releasePointerCapture();
    });
  }

  const resizeHandleRight = document.getElementById('resize-main-right');
  let resizeStartRX = 0, resizeStartRWidth = 0;
  if (resizeHandleRight) {
    resizeHandleRight.addEventListener('pointerdown', (ev) => {
      resizeStartRX = ev.clientX;
      const rightRegion = panelModel.getRegion('right');
      resizeStartRWidth = rightRegion ? rightRegion.rect.w : 260;
      resizeHandleRight.setPointerCapture(ev.pointerId);
    });
    window.addEventListener('pointermove', (ev) => {
      if (!resizeStartRX) return;
      const dx = ev.clientX - resizeStartRX;
      const newWidth = Math.max(120, Math.min(500, resizeStartRWidth + dx));
      panelModel.resizeRegion('right', { width: newWidth });
      applyLayout();
      viewRefs.renderInspector();
    });
    window.addEventListener('pointerup', () => {
      resizeStartRX = 0;
      resizeHandleRight.releasePointerCapture();
    });
  }

  const resizeHandleBottom = document.getElementById('resize-main-bottom');
  let resizeStartBY = 0, resizeStartBHeight = 0;
  if (resizeHandleBottom) {
    resizeHandleBottom.addEventListener('pointerdown', (ev) => {
      resizeStartBY = ev.clientY;
      const bottomRegion = panelModel.getRegion('bottom');
      resizeStartBHeight = bottomRegion ? bottomRegion.rect.h : 140;
      resizeHandleBottom.setPointerCapture(ev.pointerId);
    });
    window.addEventListener('pointermove', (ev) => {
      if (!resizeStartBY) return;
      const dy = ev.clientY - resizeStartBY;
      const newHeight = Math.max(80, Math.min(300, resizeStartBHeight + dy));
      panelModel.resizeRegion('bottom', { height: newHeight });
      applyLayout();
      viewRefs.renderInspector();
    });
    window.addEventListener('pointerup', () => {
      resizeStartBY = 0;
      resizeHandleBottom.releasePointerCapture();
    });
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
