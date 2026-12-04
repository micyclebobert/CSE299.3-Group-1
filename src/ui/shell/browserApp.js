import { AppController } from '../controller/AppController.js';
import { theme, createShell, Inspector, StepReadouts, Debugger, DebuggerUI, AIBuilderUI, IOAnalyzerUI, AIExplainer, SparseSummary } from '../../main.js';
import { layout } from './layout.js';
import { canvasRenderer } from '../canvas/canvasRenderer.js';
import { initInspectorTabsView } from '../panel/inspectorTabsView.js';
import { initInspectorStateView } from '../panel/inspectorStateView.js';
import { initInspectorBlochView } from '../panel/inspectorBlochView.js';
import { initInspectorHistogramView } from '../panel/inspectorHistogramView.js';
import { initInspectorDebuggerView } from '../panel/inspectorDebuggerView.js';
import { initPlacementView } from '../canvas/placementView.js';
import { panelView } from './panelView.js';
import { Tabs } from './Tabs.js';
import { ActivityBar } from './ActivityBar.js';
import { StatusBar } from './StatusBar.js';
import { restoreLayout, createLayoutAutosave } from './layoutStore.js';
import { SidebarViews } from '../sidebar/SidebarViews.js';
import { OutputLog } from '../panel/OutputLog.js';
import { outputView } from '../panel/outputView.js';
import { PaletteDrag } from '../sidebar/PaletteDrag.js';
import { BrowserUICanvas } from '../canvas/BrowserUICanvas.js';
import { BrowserUIO } from '../panel/BrowserUIO.js';
import { BrowserUIAI } from '../panel/BrowserUIAI.js';
import { BrowserUIStorage } from './BrowserUIStorage.js';
import { BrowserUIGateControls } from '../details/BrowserUIGateControls.js';
import { BrowserUICircuitLibrary } from '../sidebar/BrowserUICircuitLibrary.js';
import { themeToggle } from './themeToggle.js';
import { CommandRegistry } from '../commands/CommandRegistry.js';
import { CommandPalette } from '../commands/CommandPalette.js';
import { createKeyDispatcher } from '../commands/keybindings.js';
import { registerAppCommands } from '../commands/registerAppCommands.js';
import { contextMenuItems } from '../commands/contextMenuItems.js';
import { ContextMenu } from './ContextMenu.js';
import { bindCommandButtons, bindCommandAttributes } from '../commands/commandButtons.js';
import { GateHoverCard } from '../canvas/GateHoverCard.js';
import { AppControllerShots } from '../controller/AppControllerShots.js';

// ---------------------------------------------------------------------------
// browserApp — slim DOM orchestrator for the SimQC browser shell.
// Creates the AppController and wires the split UI modules together.
// DOM-only; single named export. Invoked from index.html via browserApp().
// ---------------------------------------------------------------------------

export function browserApp() {
  const { panelModel, history, interaction, catalog, cache } = createShell();
  // Theme tokens live in src/ui/style/tokens.css; the toggle only flips data-theme.
  themeToggle(document.documentElement, window.localStorage, document.getElementById('btn-theme'), () => refresh());

  const canvas = document.getElementById('circuit');
  const ctx = canvas && canvas.getContext('2d');

  const app = new AppController({
    history, interaction, catalog, theme: theme, Inspector, StepReadouts,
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
  };

  if (inspectorEl && tabStripEl) {
    const stateView = initInspectorStateView(app, inspectorEl);
    const blochView = initInspectorBlochView(app, inspectorEl);
    const histogramView = initInspectorHistogramView(app, inspectorEl);
    const debuggerView = initInspectorDebuggerView(app, inspectorEl);
    viewRefs.histogramView = histogramView;
    const tabsView = initInspectorTabsView(app, tabStripEl, inspectorEl, {
      renderState: stateView.renderState,
      renderBloch: blochView.renderBloch,
      renderHistogram: histogramView.renderShots,
      renderDebugger: debuggerView.renderDebugger,
      setBoundary: histogramView.setBoundary,
    });
    viewRefs.renderInspector = tabsView.renderInspector;
  }

  // Geometry is restored before the first applyLayout and autosaved after every one.
  restoreLayout(window.localStorage, panelModel);
  const autosaveLayout = createLayoutAutosave(window.localStorage, panelModel);
  const layoutInstance = layout({ app, panelModel, renderInspector: viewRefs.renderInspector, onLayout: autosaveLayout });

  const gatePropsEl = document.getElementById('gate-properties');
  const gateControls = BrowserUIGateControls(app, gatePropsEl);


  if (canvas && ctx) {
    canvasRenderer(app, canvas, ctx);
  }

  const codeEl = document.getElementById('code-view');

  const storage = BrowserUIStorage(app, codeEl);

  if (codeEl) {
    // Unapplied edits in the focused editor are never clobbered by an unrelated refresh.
    // Kept until the circuit itself changes, even if the editor loses focus (e.g. a Simulate click).
    let codeDirty = false;
    let lastCircuit = app.currentCircuit;
    app.onCode(() => {
      const circuit = app.currentCircuit;
      if (codeDirty && circuit === lastCircuit) return;
      lastCircuit = circuit;
      codeDirty = false;
      codeEl.value = app.serialize();
      if (viewRefs.library) viewRefs.library.updateLabel();
    });

    codeEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault();
        const result = app.deserialize(codeEl.value);
        if (result.ok) {
          codeDirty = false;
          app.draw();
          app.notify();
          storage.setShareUrl(app);
          storage.setExportCode(app);
        } else {
          app.setStatus((result.error === 'qubit limit exceeded' ? 'Import failed: ' : 'Invalid JSON: ') + result.error);
        }
      }
    });

    codeEl.addEventListener('input', () => {
      codeDirty = true;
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
  BrowserUIAI(app, aiOutputEl, aiPromptEl, builderOutputEl, builderConfirmEl, codeEl, viewRefs.renderInspector, AIExplainer, SparseSummary, cache, storage.setExportCode);

  const ioInputRowEl = document.getElementById('io-input-row');
  const ioOutputRowEl = document.getElementById('io-output-row');
  const ioOutputEl = document.getElementById('io-output');
  BrowserUIO(app, ioInputRowEl, ioOutputRowEl, ioOutputEl);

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
    if (gateControls) gateControls.refresh();
  }

  const canvasUi = BrowserUICanvas(app, canvas, interaction);
  // The context menu needs the command registry, which is created after the canvas views.
  let openMenu = () => {};
  const placement = initPlacementView(app, canvas, interaction, { onPlace, hoverCard: new GateHoverCard(document), feedback: canvasUi, openMenu: (kind, x, y) => openMenu(kind, x, y) });

  panelView(panelModel);

  const onTabShow = (target) => {
    if (target === 'share-url') storage.setShareUrl(app);
    if (target === 'exported-code') storage.setExportCode(app);
  };
  for (const id of ['code-ai-tab-strip', 'tab-strip']) {
    const strip = document.getElementById(id);
    if (strip) Tabs(strip, { doc: document, onShow: onTabShow });
  }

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
      if (gateControls) gateControls.refresh();
      updateHistoryButtons();
    });
  }
  viewRefs.library = BrowserUICircuitLibrary(app, { refresh, clearSelection: () => clearPaletteSelection() });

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
  registerAppCommands(registry, {
    app, refresh, canvasUi, placement, palette, doc: document, sidebar, showPanel,
    promptName: (message, fallback) => (typeof window.prompt === 'function' ? window.prompt(message, fallback) : null),
    openContextMenu: () => placement.openContextMenu(),
    library: () => viewRefs.library,
    clearPaletteSelection: () => clearPaletteSelection(),
    click: (selector) => { const el = document.querySelector(selector); if (el && typeof el.click === 'function') el.click(); },
  });
  bindCommandButtons(registry, document, () => ({}));
  bindCommandAttributes(registry, document, () => ({}));

  // Left side bar: views are registered by id; the activity bar renders whatever is registered.
  sidebar.register({ id: 'gates', title: 'Gates', icon: '\u269B' });
  sidebar.register({ id: 'library', title: 'Library', icon: '\u25A4' });
  sidebar.register({ id: 'debug', title: 'Run & Debug', icon: '\u23EF' });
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
    const statusBar = StatusBar(statusBarEl, registry, () => ({
      numQubits: app.numQubits,
      columns: app.currentCircuit ? app.currentCircuit.columns.length : 0,
      step: app.getCurrentStep(),
      total: app.getTotalSteps(),
      zoom: canvasUi.getScale ? canvasUi.getScale() : 1,
      theme: document.documentElement.dataset ? document.documentElement.dataset.theme : 'dark',
      message: lastMessage,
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
      if (gateControls) gateControls.refresh();
      if (canvasUi.armGhost) canvasUi.armGhost(app.getSelectedEntry(), ev.clientX, ev.clientY);
    });
  }

  // Only the armed palette entry is cleared; the selected canvas gate (and its panel) stays.
  function clearPaletteSelection() {
    if (!app.getSelectedEntry()) return;
    app.clearArmedEntry();
    if (canvasUi.armGhost) canvasUi.armGhost(null);
    updatePaletteSelection();
    if (gateControls) gateControls.refresh();
  }

  if (typeof document.addEventListener === 'function') {
    document.addEventListener('pointerdown', (ev) => {
      const target = ev.target;
      if (canvas && typeof canvas.contains === 'function' && canvas.contains(target)) return;
      if (gatePropsEl && typeof gatePropsEl.contains === 'function' && gatePropsEl.contains(target)) return;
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
    if (active('tab-share-url')) storage.setShareUrl(app);
    if (active('tab-exported-code')) storage.setExportCode(app);
  });

  app.draw();
  if (codeEl) { codeEl.value = app.serialize(); }
  storage.setShareUrl(app);
  storage.setExportCode(app);
  layoutInstance.applyLayout();
  updatePaletteSelection();
  updateHistoryButtons();
}
