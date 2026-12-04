// =============================================================================
// src/ui/shell/statusBarItems.js
// -----------------------------------------------------------------------------
// Pure model of the status bar: info snapshot -> ordered items. Each item has
// { id, text, title, command, warn? } where command is a registry id run on click.
// info.size ({ label, detail } from sim/limits sizeAdvisory) adds a warning item above 12 qubits.
// =============================================================================

import { MAX_DENSE_QUBITS } from '../../sim/_limits.js';

export function traceModeLabel(numQubits) {
  return numQubits <= MAX_DENSE_QUBITS ? 'Dense' : 'Ephemeral';
}

// Basis labels list the top qubit row last: row 0 is the least significant bit.
export function bitOrderHint(numQubits) {
  if (numQubits <= 1) return '|q0⟩';
  if (numQubits <= 3) return '|' + Array.from({ length: numQubits }, (_, i) => `q${numQubits - 1 - i}`).join(' ') + '⟩';
  return `|q${numQubits - 1} … q0⟩`;
}

export function statusBarItems(info) {
  const n = info.numQubits ?? 0;
  const items = [
    { id: 'qubits', text: `${n} qubit${n === 1 ? '' : 's'}`, title: 'Number of qubit rows (click to open the command palette)', command: 'palette.open' },
    { id: 'columns', text: `${info.columns ?? 0} col${info.columns === 1 ? '' : 's'}`, title: 'Number of columns (click to open the command palette)', command: 'palette.open' },
    { id: 'bits', text: bitOrderHint(n), title: 'Basis-state bit order: qubit row 0 is the rightmost bit', command: 'view.tab.state' },
    { id: 'zoom', text: `${Math.round((info.zoom ?? 1) * 100)}%`, title: 'Canvas zoom (click to reset)', command: 'view.zoomReset' },
    { id: 'ribbon', text: ribbonText(info.ribbon), title: 'State ribbon under the grid: off, probabilities or Bloch (click to cycle)', command: 'view.cycleRibbon' },
    { id: 'theme', text: info.theme === 'light' ? 'Light' : 'Dark', title: 'Toggle light/dark theme', command: 'view.toggleTheme' },
  ];
  if (info.hasDebugger !== false) {
    items.splice(2, 0,
      { id: 'step', text: info.stepLabel ?? `step ${info.step ?? 0}/${info.total ?? 0}`, title: 'Debugger step (click to step forward)', command: 'debug.step' },
      { id: 'trace', text: traceModeLabel(n), title: 'Step-trace mode, chosen by qubit count: Dense (12 qubits or fewer) keeps every step\'s state, Ephemeral replays steps from one buffer (click to open Breakpoints)', command: 'view.tab.breakpoints' });
  }
  if (info.size) {
    items.splice(1, 0, { id: 'size', text: info.size.label, title: `${info.size.detail} (open Output for the log)`, command: 'view.tab.output', warn: true });
  }
  if (info.aiLabel) items.push({ id: 'ai', text: info.aiLabel, title: info.aiTitle ?? 'AI connection status (click to check the connection)', command: 'ai.refreshStatus' });
  if (info.message) items.push({ id: 'message', text: info.message, title: 'Last message (open Output)', command: 'view.tab.output' });
  return items;
}

function ribbonText(mode) {
  return `Ribbon: ${mode === 'probabilities' ? 'P(1)' : mode === 'bloch' ? 'Bloch' : 'off'}`;
}
