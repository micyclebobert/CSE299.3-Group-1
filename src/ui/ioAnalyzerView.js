// =============================================================================
// src/ui/ioAnalyzerView.js
// -----------------------------------------------------------------------------
// Single source of truth for the I/O Analyzer browser wiring.
// DOM-only; imported exclusively by browser-ui-io.js.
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
      let html = `<div>Input rows: [${inputRows.join(', ')}]</div>`;
      html += `<div>Output rows: [${outputRows.join(', ')}]</div>`;
      html += `<div>Input rows affected in ${inputAffectedColumns.length} column(s): [${inputAffectedColumns.join(', ')}]</div>`;
      html += `<div>Output rows affected in ${outputAffectedColumns.length} column(s): [${outputAffectedColumns.join(', ')}]</div>`;
      html += `<div>Touched columns: ${touchedColumns.length}</div>`;
      html += `<div>Causal chain: ${causalChain.join(' \u2192 ')}</div>`;
      html += `<div>Summary: ${a.summary ?? ''}</div>`;
      if (s.sparse) html += `<div>Sparse top-k: ${s.sparse.topK.map((t) => t.label).join(', ')}</div>`;
      if (s.cacheHit !== undefined) html += `<div>Cache: ${s.cacheHit ? 'hit' : 'miss'} (${s.cacheKey ? s.cacheKey.slice(0, 12) : '-'})</div>`;
      ioOutputEl.innerHTML = html;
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
    const stepTrace = app.getStepTrace();
    const result = ioAnalyzer.analyze(
      flattenCircuit(app.currentCircuit),
      stepTrace,
      {
        state: stepTrace ? stepTrace.currentState : undefined,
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
