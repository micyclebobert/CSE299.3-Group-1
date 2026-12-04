// =============================================================================
// src/main.js
// -----------------------------------------------------------------------------
// Application bootstrap and dependency wiring.
//
// Per AGENTS.md rule #3 and CONVENTIONS.md §3: main.js is the ONLY file
// permitted to import gates/ and discardable feature modules
// (debugger/, inspector/, ai/). It injects gate implementations into
// circuit/GateRegistry.js, breaking the circuit/ → gates/ dependency cycle.
//
// This module is DOM-free and runs in bare Node.js.
// =============================================================================

import {
  registerFixedGate,
  registerParameterizedGate,
  seal,
  listGates,
  getGate,
  getFixedGate,
  getParameterizedGate,
} from './circuit/GateRegistry.js';

import { URLCodec } from './circuit/URLCodec.js';
import { analytic } from './sim/analytic.js';

import { I, X, Y, Z, H, S, T } from './gates/basis.js';
import { Cu1, Rx, Ry, Rz } from './gates/param.js';
import { gateInfo, getGateInfo, gateDescriptions } from './gates/gateInfo.js';

// ---------------------------------------------------------------------------
// UI shell imports (one line per folder; deleting a UI folder requires
// removing only that folder's import line(s) here).
// ---------------------------------------------------------------------------

import { PanelModel, PanelRegion, PANEL_LEFT, PANEL_MAIN, PANEL_RIGHT, PANEL_BOTTOM } from './ui/shell/panels.js';
import { theme, themeCssVariables } from './ui/style/theme.js';
import { Interaction, PHASE_IDLE, PHASE_PICKED, PHASE_DRAGGING, snapCell } from './editor/Interaction.js';
import {
  gateCatalog,
  CATEGORY_CORE,
  CATEGORY_EXTENSIONS,
  CATEGORY_SUBCIRCUITS,
  gateArity,
  gateControlCount,
  gateNeedsTarget2,
} from './editor/gatePalette.js';
import { History } from './state/History.js';

// ---------------------------------------------------------------------------
// Register all gates into the circuit-layer registry.
// This is the single import edge from gates/ into the application.
// Fixed gates (single-qubit flat tuples) and parameterized rotations are
// registered here. Multi-qubit gates (CNOT, CZ, SWAP, Toffoli) are dispatched
// by gateId in sim/Evaluator.js and sim/StepTrace.js via dedicated kernels,
// so they are catalogued in gatePalette.js but not registered as flat tuples.
// ---------------------------------------------------------------------------

registerFixedGate('I', I);
registerFixedGate('X', X);
registerFixedGate('Y', Y);
registerFixedGate('Z', Z);
registerFixedGate('H', H);
registerFixedGate('S', S);
registerFixedGate('T', T);

registerParameterizedGate('Rx', Rx);
registerParameterizedGate('Ry', Ry);
registerParameterizedGate('Rz', Rz);
registerParameterizedGate('Cu1', Cu1);

// Seal the registry so no further mutation is allowed.
seal();

// ---------------------------------------------------------------------------
// UI shell assembly: panel model (Left/Main/Right/Bottom regions), theme,
// drag-and-drop interaction state machine, gate catalog, and undo/redo
// history. All are pure (DOM-free) and constructible in bare Node.js.
// ---------------------------------------------------------------------------

// Created per call (no module-level mutable state); the browser entry builds exactly one.
export function createShell() {
  const panelModel = new PanelModel({ viewport: { x: 0, y: 0, w: 1200, h: 800 } });
  panelModel.addRegion(new PanelRegion({ id: PANEL_LEFT, rect: { x: 0, y: 0, w: 260, h: 800 }, zIndex: 0 }));
  panelModel.addRegion(new PanelRegion({ id: PANEL_MAIN, rect: { x: 260, y: 0, w: 680, h: 540 }, zIndex: 0 }));
  panelModel.addRegion(new PanelRegion({ id: PANEL_RIGHT, rect: { x: 940, y: 0, w: 260, h: 800 }, zIndex: 0 }));
  panelModel.addRegion(new PanelRegion({ id: PANEL_BOTTOM, rect: { x: 0, y: 540, w: 1200, h: 260 }, zIndex: 0 }));
  return {
    panelModel,
    history: new History(),
    interaction: new Interaction(),
    catalog: gateCatalog(),
    cache: Cache ? new Cache({ storage: aiCacheStorage }) : null,
  };
}

// ---------------------------------------------------------------------------
// Discardable feature leaves are loaded dynamically with try/catch so a
// deleted leaf folder degrades to undefined names instead of a link-time
// crash. Deleting any leaf folder requires no edit to this file. The
// playback and breakpoint modules self-register onto Debugger.prototype via
// Object.assign, so they load alongside Debugger.
// ---------------------------------------------------------------------------

// Browsers report a failed module fetch as a code-less TypeError whose text is engine-specific.
const FETCH_FAILURE = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i;

function isMissingLeaf(path, err) {
  if (!err) return false;
  if (err.code === 'ERR_MODULE_NOT_FOUND') {
    // Only the leaf's own file counts; a nested import failing inside it is a real error.
    const own = path.startsWith('file:') ? decodeURIComponent(new URL(path).pathname) : path.replace(/^\.\//, '');
    const target = /Cannot find module '([^']+)'/.exec(String(err.message));
    return target !== null && target[1].endsWith(own);
  }
  return err instanceof TypeError && !err.code && FETCH_FAILURE.test(String(err.message));
}

export async function loadLeaf(path) {
  try {
    return await import(path);
  } catch (err) {
    // A missing leaf is expected; every other load error is logged as a warning.
    if (!isMissingLeaf(path, err)) console.warn(`${path} failed to load: ${err && err.message}`);
    return {};
  }
}

// Persistent cache storage adapter for Node.js (browsers stay in-memory only).
// FileSystemStorage is synchronous, as Cache expects. Because leaves load via
// loadLeaf, deleting ai/ (or any leaf folder) needs no edit in this file.
const aiCacheStorage = await (async () => {
  if (typeof process === 'undefined' || !process.versions?.node) return null;
  try {
    const fs = await import('node:fs');
    const cacheMod = await loadLeaf('./ai/Cache.js');
    if (cacheMod.FileSystemStorage) {
      return new cacheMod.FileSystemStorage('.dump/ai-cache', fs);
    }
  } catch {
    // Cache stays in-memory only.
  }
  return null;
})();

const dbgMod = await loadLeaf('./debugger/Debugger.js');
const { Debugger } = dbgMod;

const dbgUIMod = await loadLeaf('./debugger/DebuggerUI.js');
const { DebuggerUI } = dbgUIMod;

await loadLeaf('./debugger/DebuggerPlayback.js');
await loadLeaf('./debugger/DebuggerBreakpoints.js');

const inspMod = await loadLeaf('./inspector/Inspector.js');
const { Inspector } = inspMod;

const inspUIMod = await loadLeaf('./inspector/InspectorUI.js');
const { InspectorUI } = inspUIMod;

const aiMod = await loadLeaf('./ai/registry.js');
const registry = aiMod?.registry;

const AIExplainer = registry ? await registry.get('AIExplainer') : undefined;
const IOAnalyzer = registry ? await registry.get('IOAnalyzer') : undefined;
const AIBuilder = registry ? await registry.get('AIBuilder') : undefined;
const SparseSummary = registry ? await registry.get('SparseSummary') : undefined;
const AIBuilderUI = registry ? await registry.get('AIBuilderUI') : undefined;
const IOAnalyzerUI = registry ? await registry.get('IOAnalyzerUI') : undefined;
const Cache = registry ? await registry.get('Cache') : undefined;
const OllamaStatus = registry ? await registry.get('OllamaStatus') : undefined;

// Example circuits (algorithm builders live behind this catalog); empty when examples/ is deleted.
const exampleMod = await loadLeaf('./examples/exampleCatalog.js');
const examples = exampleMod.exampleCatalog ? exampleMod.exampleCatalog() : [];

// Everything the browser shell needs from the leaves; index.html hands it to browserApp(deps).
export function browserDeps() {
  return {
    theme, gateInfo, createShell, analytic, examples,
    Inspector, Debugger, DebuggerUI,
    AIBuilderUI, IOAnalyzerUI, AIExplainer, AIBuilder, IOAnalyzer, SparseSummary, OllamaStatus,
  };
}

// ---------------------------------------------------------------------------
// Application entry point (browser / CLI wiring would go here).
// ---------------------------------------------------------------------------

export { registerFixedGate, registerParameterizedGate, seal, listGates, getGate, getFixedGate, getParameterizedGate };

// ---------------------------------------------------------------------------
// UI shell exports (browser entry point consumes these).
// ---------------------------------------------------------------------------

export { URLCodec };
export { gateInfo, getGateInfo, gateDescriptions, analytic, examples };
export { theme, themeCssVariables, CATEGORY_CORE, CATEGORY_EXTENSIONS, CATEGORY_SUBCIRCUITS };
export { gateArity, gateControlCount, gateNeedsTarget2 };
export { PHASE_IDLE, PHASE_PICKED, PHASE_DRAGGING, snapCell } from './editor/Interaction.js';

// ---------------------------------------------------------------------------
// Discardable feature leaf exports (browser controller consumes these).
// ---------------------------------------------------------------------------

export { DebuggerUI, Debugger, InspectorUI, Inspector };
export { AIExplainer, IOAnalyzer, AIBuilder, AIBuilderUI, IOAnalyzerUI, Cache, SparseSummary, OllamaStatus };
