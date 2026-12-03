// =============================================================================
// src/ui/BrowserUIO.js
// -----------------------------------------------------------------------------
// Thin wrapper delegating to src/ui/ioAnalyzerView.js (single source of truth).
// DOM-only; imported exclusively by browserApp.js.
// =============================================================================

import { initIOAnalyzerView } from './ioAnalyzerView.js';

export function initIOAnalyzer(app, ioInputRowsEl, ioOutputRowsEl, ioOutputEl) {
  initIOAnalyzerView(app, ioInputRowsEl, ioOutputRowsEl, ioOutputEl);
}

export { initIOAnalyzer as browserUiIo };
export { initIOAnalyzer as BrowserUIO };
