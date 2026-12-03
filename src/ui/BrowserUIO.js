// =============================================================================
// src/ui/BrowserUIO.js
// -----------------------------------------------------------------------------
// Thin wrapper delegating to src/ui/ioAnalyzerView.js (single source of truth).
// DOM-only; imported exclusively by browserApp.js.
// =============================================================================

import { ioAnalyzerView } from './ioAnalyzerView.js';

export function BrowserUIO(app, ioInputRowsEl, ioOutputRowsEl, ioOutputEl) {
  ioAnalyzerView(app, ioInputRowsEl, ioOutputRowsEl, ioOutputEl);
}

