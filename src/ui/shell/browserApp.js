import { AppController } from '../controller/AppController.js';
import { theme, gateInfo, createShell, Inspector, Debugger, DebuggerUI, AIBuilderUI, IOAnalyzerUI, AIExplainer, AIBuilder, IOAnalyzer, SparseSummary, OllamaStatus, analytic, examples } from '../../main.js';
import { layout } from './layout.js';
import { canvasRenderer } from '../canvas/canvasRenderer.js';
import { initInspectorTabsView } from '../panel/inspectorTabsView.js';
import { initInspectorStateView } from '../panel/inspectorStateView.js';
import { blochGridView } from '../panel/blochGridView.js';
import { measureOnceView } from '../panel/measureOnceView.js';
import { codeEditorView } from '../panel/codeEditorView.js';
import { initInspectorHistogramView } from '../panel/inspectorHistogramView.js';
import { initPlacementView } from '../canvas/placementView.js';
import { panelView } from './panelView.js';
import { Tabs } from './Tabs.js';
import { ActivityBar } from './ActivityBar.js';
import { StatusBar } from './StatusBar.js';
import { restoreLayout, createLayoutAutosave } from './layoutStore.js';
import { SidebarViews } from '../sidebar/SidebarViews.js';
import { BreakpointsView } from '../sidebar/BreakpointsView.js';
import { breakpointPersistence } from './breakpointPersistence.js';
import { DebugBar } from '../canvas/DebugBar.js';
import { OutputLog } from '../panel/OutputLog.js';
import { outputView } from '../panel/outputView.js';
import { PaletteDrag } from '../sidebar/PaletteDrag.js';
import { BrowserUICanvas } from '../canvas/BrowserUICanvas.js';
import { insightsSetup } from './insightsSetup.js';
import { BrowserUIStorage } from './BrowserUIStorage.js';
import { DetailsPanel } from '../details/DetailsPanel.js';
import { BrowserUICircuitLibrary } from '../sidebar/BrowserUICircuitLibrary.js';
import { themeToggle } from './themeToggle.js';
import { ribbonStore as createRibbonStore } from './ribbonStore.js';
import { CommandRegistry } from '../commands/CommandRegistry.js';
import { CommandPalette } from '../commands/CommandPalette.js';
import { createKeyDispatcher } from '../commands/keybindings.js';
import { registerAppCommands } from '../commands/registerAppCommands.js';
import { contextMenuItems } from '../commands/contextMenuItems.js';
import { ContextMenu } from './ContextMenu.js';
import { bindCommandButtons, bindCommandAttributes } from '../commands/commandButtons.js';
import { GateHoverCard } from '../canvas/GateHoverCard.js';
import { AppControllerShots } from '../controller/AppControllerShots.js';
import { learnSetup } from '../learn/learnSetup.js';
import { helpSetup } from '../learn/helpSetup.js';
import { safeStorage } from './safeStorage.js';

// ---------------------------------------------------------------------------
// browserApp — slim DOM orchestrator for the SimQC browser shell.
// Creates the AppController and wires the split UI modules together.
// DOM-only; single named export. Invoked from index.html via browserApp().
// ---------------------------------------------------------------------------

export function browserApp() {
  const store = safeStorage(window);
  const { panelModel, history, interaction, catalog, cache } = createShell();
  // Theme tokens live in src/ui/style/tokens.css; the toggle only flips data-theme.
  themeToggle(document.documentElement, store, document.getElementById('btn-theme'), () => refresh());

  const canvas = document.getElementById('circuit');
  const ctx = canvas && canvas.getContext('2d');

  const app = new AppController({
    history, interaction, catalog, theme: theme, Inspector,
    Debugger, DebuggerUI,
    AIBuilderUI, IOAnalyzerUI,
    cache, gateInfo,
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
  };

  if (inspectorEl && tabStripEl) {
    const stateView = initInspectorStateView(app, inspectorEl);
    const blochView = blochGridView(app, inspectorEl);
    const shotsHistEl = document.getElementById('shots-histogram') || inspectorEl;
    const histogramView = initInspectorHistogramView(app, shotsHistEl);
    const measureView = measureOnceView(app, { buttonEl: document.getElementById('btn-measure-once'), listEl: document.getElementById('measure-log') });
    viewRefs.histogramView = histogramView;
    const tabsView = initInspectorTabsView(app, tabStripEl, inspectorEl, {
      renderState: stateView.renderState,
      renderBloch: blochView.renderBloch,
      renderHistogram: () => { histogramView.renderShots(); measureView.render(); },
      setBoundary: histogramView.setBoundary,
    });
    viewRefs.renderInspector = tabsView.renderInspector;
  }

  // Geometry is restored before the first applyLayout and autosaved after every one.
  restoreLayout(store, panelModel);
  const autosaveLayout = createLayoutAutosave(store, panelModel);
  const layoutInstance = layout({ app, panelModel, renderInspector: viewRefs.renderInspector, onLayout: autosaveLayout });

  // Contextual Details panel (right): follows the selection and the debugger step.
  const detailsEl = document.getElementById('details-content');
  const details = detailsEl ? DetailsPanel(detailsEl, app, { doc: document, getNote: () => (viewRefs.learn ? viewRefs.learn.note() : '') }) : null;

  if (canvas && ctx) {
    canvasRenderer(app, canvas, ctx);
  }

  const codeEl = document.getElementById('code-view');

  const storage = BrowserUIStorage(app, codeEl);

  if (codeEl) {
    codeEditorView(app, codeEl, {
      errorEl: document.getElementById('code-error'),
      onApplied: () => { storage.setShareUrl(app); storage.setExportCode(app); },
      onCircuit: () => { if (viewRefs.library) viewRefs.library.updateLabel(); },
    });
  }

  function updatePaletteSelection() {
    const paletteEl = document.getElementById('gate-palette');
    const selected = app.getSelectedEntry();
    const selectedName = selected ? selected.name : null;
    if (!paletteEl) return;
    for (const btn of paletteEl.querySelectorAll('button[data-name]')) {
      btn.classList.toggle('selected', btn.dataset.name === selectedName);
    }
  }

  function onPlace() {
    viewRefs.renderInspector();
    storage.setShareUrl(app);
    storage.setExportCode(app);
    updatePaletteSelection();
  }

  const canvasUi = BrowserUICanvas(app, canvas, interaction);
  // The context menu needs the command registry, which is created after the canvas views.
  let openMenu = () => {};
  const placement = initPlacementView(app, canvas, interaction, { onPlace, hoverCard: new GateHoverCard(document, { gateInfo }), feedback: canvasUi, openMenu: (kind, x, y) => openMenu(kind, x, y) });

  panelView(panelModel);

  const onTabShow = (target) => {
    if (target === 'code') { storage.setShareUrl(app); storage.setExportCode(app); }
  };
  const bottomStrip = document.getElementById('tab-strip');
  if (bottomStrip) Tabs(bottomStrip, { doc: document, onShow: onTabShow });

  // Output tab: every setStatus message is logged with a timestamp; only errors toast.
  const outputLog = new OutputLog();
  const outputLogEl = document.getElementById('output-log');
  if (outputLogEl) outputView(outputLogEl, outputLog, { doc: document, clearBtn: document.getElementById('btn-output-clear') });
  app.onStatus((msg, level) => { outputLog.append(msg, level); });

  const zoomReadout = document.getElementById('zoom-readout');
  if (zoomReadout) app.onRender(({ scale = 1 } = {}) => { zoomReadout.textContent = `${Math.round(scale * 100)}%`; });

  const btnUndo = document.getElementById('btn-undo');
  const btnRedo = document.getElementById('btn-redo');

  const refresh = () => {
    viewRefs.renderInspector(); // also redraws the canvas
    storage.setShareUrl(app);
    storage.setExportCode(app);
    updateHistoryButtons();
  };

  function updateHistoryButtons() {
    if (btnUndo) btnUndo.disabled = !app.canUndo;
    if (btnRedo) btnRedo.disabled = !app.canRedo;
  }
  if (typeof app.onChange === 'function') {
    app.onChange(() => {
      updateHistoryButtons();
    });
  }
  viewRefs.library = BrowserUICircuitLibrary(app, {
    refresh, clearSelection: () => clearPaletteSelection(),
    onOpened: (kind, parent) => { if (viewRefs.learn) viewRefs.learn.documentOpened(kind, parent); },
    onRelabel: () => { if (viewRefs.learn) viewRefs.learn.docTabs.render(); },
  });

  // One command registry + one keydown dispatcher replace the per-module key handlers.
  const registry = new CommandRegistry();
  const palette = new CommandPalette(registry, () => ({}), document);
  const sidebar = new SidebarViews();
  const showPanel = (id) => {
    const region = panelModel.getRegion(id);
    if (region && !region.visible) { panelModel.toggle(id); layoutInstance.applyLayout(); }
  };
  const contextMenu = new ContextMenu(registry, { doc: document, getContext: () => ({}) });
  openMenu = (kind, x, y) => { contextMenu.open(contextMenuItems(kind, registry, {}), x, y); };
  const ribbonStore = createRibbonStore(store);
  app.setRibbonMode(ribbonStore.load());
  registerAppCommands(registry, {
    app, refresh, ribbonStore, canvasUi, placement, palette, doc: document, sidebar, showPanel,
    promptName: (message, fallback) => (typeof window.prompt === 'function' ? window.prompt(message, fallback) : null),
    openContextMenu: () => placement.openContextMenu(),
    details: () => details,
    library: () => viewRefs.library,
    breakpointsView: () => viewRefs.breakpoints,
    clearPaletteSelection: () => clearPaletteSelection(),
    click: (selector) => { const el = document.querySelector(selector); if (el && typeof el.click === 'function') el.click(); },
  });
  // Insights tab: analyses, AI status and results. `ai` is null when the ai/ leaf is deleted.
  const ai = AIExplainer || IOAnalyzer || AIBuilder ? { Explainer: AIExplainer, SparseSummary, IOAnalyzer, AIBuilder } : null;
  let statusBar = null;
  const insights = insightsSetup(app, {
    commands: registry, rootEl: document.getElementById('insights-root'), doc: document, ai, ollama: OllamaStatus, analytic,
    storage: store, refresh,
    showTab: () => { showPanel('bottom'); document.querySelector('#tabbtn-insights')?.click(); },
    onStatusChange: () => { if (statusBar) statusBar.update(); },
  });
  // Side bar views are registered before the learning layer adds Examples (the first view stays active).
  sidebar.register({ id: 'gates', title: 'Gates', icon: '\u269B' });
  sidebar.register({ id: 'library', title: 'Library', icon: '\u25A4' });
  sidebar.register({ id: 'debug', title: 'Run & Debug', icon: '\u23EF' });
  const help = helpSetup(app, {
    commands: registry, doc: document, storage: store, canvas, getScale: () => (canvasUi.getScale ? canvasUi.getScale() : 1),
    showWelcome: () => viewRefs.learn.docTabs.openWelcome(), showDocument: () => viewRefs.learn.docTabs.showDocument(),
  });
  viewRefs.learn = learnSetup(app, {
    walkthroughs: help.list, openWalkthrough: help.open,
    commands: registry, library: viewRefs.library, examples: examples ?? [], doc: document, storage: store, sidebar, showPanel,
    details: () => details,
    els: { strip: document.getElementById('doc-tabs'), breadcrumb: document.getElementById('doc-breadcrumb'), back: document.getElementById('doc-back'), welcome: document.getElementById('tab-welcome'), examples: document.getElementById('sidebar-view-examples') },
  });
  bindCommandButtons(registry, document, () => ({}));
  bindCommandAttributes(registry, document, () => ({}));
  // Floating debug bar (editor) and Run & Debug breakpoint list (side bar); both hide/refresh from app state.
  const debugDock = document.getElementById('debug-bar');
  const debugBar = debugDock ? DebugBar(debugDock, registry, app, { doc: document }) : null;
  const debugViewEl = document.getElementById('sidebar-view-debug');
  const runDebug = debugViewEl ? BreakpointsView(debugViewEl, app, { doc: document }) : null;
  viewRefs.breakpoints = runDebug;
  const bpPersist = breakpointPersistence(app, store);
  app.onRender(() => { if (debugBar) debugBar.refresh(); if (runDebug) runDebug.refresh(); bpPersist.sync(); });

  // Left side bar: views are registered by id; the activity bar renders whatever is registered.
  const activityEl = document.getElementById('activity-bar');
  if (activityEl) {
    ActivityBar(activityEl, sidebar, {
      doc: document, titleEl: document.getElementById('sidebar-title'),
      onActiveClick: () => { panelModel.toggle('left'); layoutInstance.applyLayout(); },
    });
  }

  const statusBarEl = document.getElementById('statusbar');
  if (statusBarEl) {
    let lastMessage = '';
    app.onStatus((msg) => { lastMessage = msg; statusBar.update(); });
    statusBar = StatusBar(statusBarEl, registry, () => ({
      numQubits: app.numQubits,
      columns: app.currentCircuit ? app.currentCircuit.columns.length : 0,
      step: app.getCurrentStep(),
      total: app.getTotalSteps(),
      ribbon: app.getRibbonMode(),
      zoom: canvasUi.getScale ? canvasUi.getScale() : 1,
      theme: document.documentElement.dataset ? document.documentElement.dataset.theme : 'dark',
      message: lastMessage,
      aiLabel: insights.aiStatus.label(),
      aiTitle: insights.aiStatus.title(),
    }), { doc: document });
    app.onRender(() => { statusBar.update(); });
    statusBar.update();
  }
  if (typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', createKeyDispatcher(registry, () => ({})));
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
      if (floored > AppControllerShots.MAX_SHOTS) {
        app.setStatus(`Shots value ${floored} exceeds upper bound ${AppControllerShots.MAX_SHOTS}. Keeping ${app.shots}.`);
        return;
      }
      app.setShots(floored);
    });
  }

  const btnSample = document.getElementById('btn-sample');
  if (btnSample) {
    btnSample.addEventListener('click', () => { app.resample(); });
  }

  const paletteEl = document.getElementById('gate-palette');
  if (paletteEl) {
    if (typeof document.addEventListener === 'function') PaletteDrag(paletteEl, app, placement, { doc: document, onArm: updatePaletteSelection });
    paletteEl.addEventListener('click', (ev) => {
      app.setArmSticky(ev.shiftKey === true);
      updatePaletteSelection();
      if (canvasUi.armGhost) canvasUi.armGhost(app.getSelectedEntry(), ev.clientX, ev.clientY);
    });
  }

  // Only the armed palette entry is cleared; the selected canvas gate (and its panel) stays.
  function clearPaletteSelection() {
    if (!app.getSelectedEntry()) return;
    app.clearArmedEntry();
    if (canvasUi.armGhost) canvasUi.armGhost(null);
    updatePaletteSelection();
  }

  if (typeof document.addEventListener === 'function') {
    document.addEventListener('pointerdown', (ev) => {
      const target = ev.target;
      if (canvas && typeof canvas.contains === 'function' && canvas.contains(target)) return;
      if (detailsEl && typeof detailsEl.contains === 'function' && detailsEl.contains(target)) return;
      clearPaletteSelection();
    });
  }

  for (const btn of document.querySelectorAll('.panel-toggle')) {
    btn.addEventListener('click', () => {
      setTimeout(() => { layoutInstance.applyLayout(); updatePaletteSelection(); }, 0);
    });
  }


  const btnLayoutSave = document.getElementById('btn-layout-save');
  const btnLayoutLoad = document.getElementById('btn-layout-load');
  if (btnLayoutSave) {
    btnLayoutSave.addEventListener('click', () => {
      try {
        const saved = panelModel.saveLayout();
        localStorage.setItem('simqc-layout-v1', JSON.stringify(saved));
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
        panelModel.loadLayout(JSON.parse(raw));
        layoutInstance.applyLayout();
        app.setStatus('Layout loaded from localStorage.');
      } catch (err) {
        app.setStatus('Layout load failed: ' + err.message);
      }
    });
  }

  // Export/share tabs follow the circuit while they are visible.
  app.onChange(() => {
    const active = (id) => { const el = document.getElementById(id); return el && el.classList && el.classList.contains('active'); };
    if (active('tab-code')) { storage.setShareUrl(app); storage.setExportCode(app); }
  });

  bpPersist.restore();
  app.draw();
  if (codeEl) { codeEl.value = app.serialize(); }
  storage.setShareUrl(app);
  storage.setExportCode(app);
  layoutInstance.applyLayout();
  updatePaletteSelection();
  updateHistoryButtons();
}
