// =============================================================================
// src/ui/ioAnalyzerView.js
// -----------------------------------------------------------------------------
// Single source of truth for the I/O Analyzer browser wiring.
// DOM-only; imported exclusively by BrowserUIO.js.
// Accepts comma-separated text inputs for row indices (e.g. "0,1,2"),
// a boundary selector (final state vs virtual step) with a step input,
// parses/validates rows, wires setInputRows/setOutputRows, calls
// ioAnalyzer.analyze() with stateBoundary + selectedStep + state, and
// renders the analysis result, causal chain and sparse top-k.
// =============================================================================

import { flattenCircuit } from '../circuit/Flatten.js';

const STATUS_OK = 'ok';
const STATUS_ERROR = 'error';

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

export function initIOAnalyzerView(app, ioInputRowsEl, ioOutputRowsEl, ioOutputEl) {
  function boundaryState(boundary, step, stepTrace) {
    if (!stepTrace) return undefined;
    if (typeof app.getStateAtStep === 'function') {
      const at = boundary === 'step' ? step : stepTrace.scheduleLength;
      const state = app.getStateAtStep(at);
      if (state) return state;
    }
    return stepTrace.currentState;
  }

  ioOutputEl.style.whiteSpace = 'pre-wrap';
  const ioAnalyzer = app.ioAnalyzer;
  const section = ioOutputEl.parentElement;
  const btnAnalyze = document.getElementById('btn-analyze');
  if (!ioAnalyzer) {
    if (btnAnalyze) btnAnalyze.disabled = true;
    ioOutputEl.textContent = 'I/O Analyzer unavailable.';
    return;
  }

  ioAnalyzer.onChange((s) => {
    if (s.status === STATUS_ERROR) {
      ioOutputEl.textContent = 'Error: ' + (s.error || '');
    } else if (s.status === STATUS_OK && s.analysis) {
      const a = s.analysis;
      const inputRows = asArray(a.inputRows);
      const outputRows = asArray(a.outputRows);
      const inputAffectedColumns = asArray(a.inputAffectedColumns);
      const outputAffectedColumns = asArray(a.outputAffectedColumns);
      const touchedColumns = asArray(a.touchedColumns);
      const causalChain = asArray(a.causalChain);
      // textContent only: gate ids and summaries are data, never markup.
      const lines = [
        `Input rows: [${inputRows.join(', ')}]`,
        `Output rows: [${outputRows.join(', ')}]`,
        `Input rows affected in ${inputAffectedColumns.length} column(s): [${inputAffectedColumns.join(', ')}]`,
        `Output rows affected in ${outputAffectedColumns.length} column(s): [${outputAffectedColumns.join(', ')}]`,
        `Touched columns: ${touchedColumns.length}`,
        `Causal chain: ${causalChain.join(' \u2192 ')}`,
        `Summary: ${a.summary ?? ''}`,
      ];
      if (s.sparse) lines.push(`Sparse top-k: ${s.sparse.topK.map((t) => t.label).join(', ')}`);
      if (s.cacheHit !== undefined) lines.push(`Cache: ${s.cacheHit ? 'hit' : 'miss'} (${s.cacheKey ? s.cacheKey.slice(0, 12) : '-'})`);
      ioOutputEl.textContent = lines.join('\n');
    } else {
      ioOutputEl.textContent = '';
    }
  });

  const boundarySelect = document.createElement('select');
  boundarySelect.id = 'io-state-boundary';
  const finalOpt = document.createElement('option');
  finalOpt.value = 'final';
  finalOpt.textContent = 'Final state';
  const stepOpt = document.createElement('option');
  stepOpt.value = 'step';
  stepOpt.textContent = 'Virtual step';
  boundarySelect.appendChild(finalOpt);
  boundarySelect.appendChild(stepOpt);

  const stepLabel = document.createElement('span');
  stepLabel.textContent = ' step:';
  stepLabel.style.marginLeft = '6px';
  const stepInput = document.createElement('input');
  stepInput.id = 'io-selected-step';
  stepInput.type = 'number';
  stepInput.min = '0';
  stepInput.value = '0';
  stepInput.style.width = '60px';
  stepInput.style.marginLeft = '6px';

  if (section) {
    section.appendChild(boundarySelect);
    section.appendChild(stepLabel);
    section.appendChild(stepInput);
  }

  function parseRowText(text) {
    if (text === '') return [];
    return text.split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => Number.isInteger(n));
  }

  function runAnalysis() {
    const inputText = ioInputRowsEl.value.trim();
    const outputText = ioOutputRowsEl.value.trim();
    let inputRows;
    let outputRows;
    try {
      inputRows = parseRowText(inputText);
      outputRows = parseRowText(outputText);
    } catch {
      app.setStatus('Invalid row indices.');
      return;
    }
    try {
      ioAnalyzer.setInputRows(inputRows);
      ioAnalyzer.setOutputRows(outputRows);
    } catch (err) {
      app.setStatus(err.message);
      return;
    }

    const stateBoundary = boundarySelect.value;
    const selectedStep = stateBoundary === 'step' ? (parseInt(stepInput.value, 10) || 0) : null;
    if (selectedStep !== null && selectedStep < 0) {
      app.setStatus('Step must be 0 or greater.');
      return;
    }
    const stepTrace = app.getStepTrace();
    const result = ioAnalyzer.analyze(
      flattenCircuit(app.currentCircuit),
      stepTrace,
      {
        // Top-k and the readout describe the selected boundary, not wherever the debugger sits.
        state: boundaryState(stateBoundary, selectedStep, stepTrace),
        numQubits: app.numQubits,
        stateBoundary,
        selectedStep,
      }
    ) || {};
    if (result.status === STATUS_ERROR) {
      app.setStatus(`Analysis error: ${result.error || ''}`);
    } else {
      app.setStatus('Analysis complete.');
    }
  }

  if (btnAnalyze) {
    btnAnalyze.addEventListener('click', runAnalysis);
  }
}

export { initIOAnalyzerView as ioAnalyzerView };
