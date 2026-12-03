// =============================================================================
// src/ui/BrowserUIAI.js
// -----------------------------------------------------------------------------
// AI Explainer and AI Builder browser wiring. Reads the #builder-model field
// and passes the selected model to setModel()/build(). Exposes cache hit/miss
// and retry details in the builder output.
// DOM-only; imported exclusively by browserApp.js.
// =============================================================================

export function initAIViews(app, aiOutputEl, aiPromptEl, builderOutputEl, builderConfirmEl, codeEl, renderInspector, AIExplainer, SparseSummary, cache, setExportCode) {
  // ---------------------------------------------------------------------------
  // AI Explainer
  // ---------------------------------------------------------------------------
  if (AIExplainer && SparseSummary && aiOutputEl) {
    import('./aiExplainerView.js').then(({ initAIExplainerView }) => {
      initAIExplainerView(app, aiOutputEl, AIExplainer, SparseSummary, cache);
    });
  }

  // ---------------------------------------------------------------------------
  // AI Builder
  // ---------------------------------------------------------------------------
  const aiBuilder = app.aiBuilder;
  if (!aiBuilder) {
    const btn = document.getElementById('btn-build');
    if (btn) btn.disabled = true;
    builderOutputEl.textContent = 'AI Builder unavailable.';
    return;
  }

  aiBuilder.onChange((s) => {
    if (s.status === 'error') {
      builderOutputEl.textContent = 'Build error: ' + (s.error || '');
      builderConfirmEl.textContent = '';
      const retryBtn = document.getElementById('btn-builder-retry');
      if (retryBtn) retryBtn.style.display = 'inline-block';
    } else if (s.status === 'ok') {
      builderOutputEl.textContent = s.generatedJson || '';
      builderConfirmEl.textContent = s.cacheHit !== undefined ? (s.cacheHit ? '(cache hit)' : '(cache miss)') : '';
      const retryBtn = document.getElementById('btn-builder-retry');
      if (retryBtn) retryBtn.style.display = 'none';
    } else {
      builderOutputEl.textContent = '';
      builderConfirmEl.textContent = '';
      const retryBtn = document.getElementById('btn-builder-retry');
      if (retryBtn) retryBtn.style.display = 'none';
    }
  });

  const retryBtn = document.getElementById('btn-builder-retry');
  if (retryBtn) {
    retryBtn.style.display = 'none';
    retryBtn.addEventListener('click', () => {
      const btnBuild = document.getElementById('btn-build');
      if (btnBuild) btnBuild.click();
    });
  }

  const qubitsEl = document.getElementById('builder-qubits');
  if (qubitsEl) {
    qubitsEl.value = String(aiBuilder.numQubits);
    qubitsEl.addEventListener('change', () => {
      const n = parseInt(qubitsEl.value, 10);
      if (Number.isInteger(n) && n >= 1) {
        const limitStatus = app.getQubitLimitStatus(n);
        if (!limitStatus.allowed) {
          app.setStatus(`Builder refused: ${n} qubits exceeds browser limit of ${limitStatus.maxQubits}.`);
          return;
        }
        aiBuilder.setNumQubits(n);
      }
    });
  }

  // Keep the field in step with circuit changes (rows added/removed, imports, new circuit).
  if (qubitsEl && typeof app.onChange === 'function') {
    app.onChange(() => {
      const value = String(aiBuilder.numQubits);
      if (qubitsEl.value !== value && (typeof document === 'undefined' || document.activeElement !== qubitsEl)) qubitsEl.value = value;
    });
  }

  const modelEl = document.getElementById('builder-model');
  if (modelEl) {
    modelEl.value = aiBuilder.getModel ? aiBuilder.getModel() : 'qwen2.5:3b';
  }

  const buildBtn = document.getElementById('btn-build');
  let requestId = 0;
  buildBtn.addEventListener('click', async () => {
    if (buildBtn.disabled) return;
    const myRequest = ++requestId;
    buildBtn.disabled = true;
    try {
      await runBuild(myRequest);
    } finally {
      buildBtn.disabled = false;
    }
  });

  async function runBuild(myRequest) {
    builderOutputEl.textContent = 'Building…';
    builderConfirmEl.textContent = '';
    const retryBtn = document.getElementById('btn-builder-retry');
    if (retryBtn) retryBtn.style.display = 'none';
    const modelEl2 = document.getElementById('builder-model');
    const model = modelEl2 ? modelEl2.value.trim() : undefined;
    aiBuilder.setPrompt(aiPromptEl.value);
    if (model && typeof aiBuilder.setModel === 'function') aiBuilder.setModel(model);
    const startedEpoch = app.documentEpoch;
    const result = await aiBuilder.build();
    // A newer click or an edit of the document while waiting makes this answer stale.
    if (myRequest !== requestId || app.documentEpoch !== startedEpoch) {
      builderOutputEl.textContent = 'Build discarded: the circuit changed while the AI was working.';
      return;
    }
    const modelName = aiBuilder.model || model || 'default';
    if (result.status === 'ok' && result.circuit) {
      const limitStatus = app.getQubitLimitStatus(result.circuit.numQubits);
      if (!limitStatus.allowed) {
        builderOutputEl.textContent = `Build refused: ${result.circuit.numQubits} qubits exceeds browser limit of ${limitStatus.maxQubits}.`;
        return;
      }
      const currentCols = app.currentCircuit ? app.currentCircuit.columns.length : 0;
      if (currentCols > 0) {
        if (!confirm(`Replace the current circuit (${currentCols} column(s)) with the AI-built circuit?`)) {
          builderOutputEl.textContent = 'Build cancelled: circuit not replaced.';
          return;
        }
      }
      app.applyCircuit(result.circuit);
      app.draw();
      if (typeof renderInspector === 'function') renderInspector();
      if (codeEl) codeEl.value = app.serialize();
      if (typeof setExportCode === 'function') setExportCode(app);
      builderOutputEl.textContent = 'Circuit applied to editor.';
      builderConfirmEl.textContent = `Model: ${modelName} ${result.cacheHit !== undefined ? (result.cacheHit ? ' • cache hit' : ' • cache miss') : ''}`;
    } else {
      builderOutputEl.textContent = 'Build failed: ' + (result.error || 'unknown error') + ` (model: ${modelName})`;
      const retryBtn2 = document.getElementById('btn-builder-retry');
      if (retryBtn2) retryBtn2.style.display = 'inline-block';
    }
  }
}

export { initAIViews as browserUiAi };
export { initAIViews as BrowserUIAI };
