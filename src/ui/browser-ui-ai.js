// =============================================================================
// src/ui/browser-ui-ai.js
// -----------------------------------------------------------------------------
// AI Explainer and AI Builder browser wiring. Reads the #builder-model field
// and passes the selected model to setModel()/build(). Exposes cache hit/miss
// and retry details in the builder output.
// DOM-only; imported exclusively by browserApp.js.
// =============================================================================

export function initAIViews(app, aiOutputEl, aiPromptEl, builderOutputEl, builderConfirmEl, codeEl, renderInspector, AIExplainer, SparseSummary, cache) {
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
      builderOutputEl.textContent = 'Error: ' + (s.error || '');
      builderConfirmEl.textContent = '';
    } else if (s.status === 'ok') {
      builderOutputEl.textContent = s.generatedJson || '';
      builderConfirmEl.textContent = s.cacheHit !== undefined ? (s.cacheHit ? '(cache hit)' : '(cache miss)') : '';
    } else {
      builderOutputEl.textContent = '';
      builderConfirmEl.textContent = '';
    }
  });

  const qubitsEl = document.getElementById('builder-qubits');
  if (qubitsEl) {
    qubitsEl.value = String(aiBuilder.numQubits);
    qubitsEl.addEventListener('change', () => {
      const n = parseInt(qubitsEl.value, 10);
      if (Number.isInteger(n) && n >= 1) aiBuilder.setNumQubits(n);
    });
  }

  const modelEl = document.getElementById('builder-model');
  if (modelEl) {
    modelEl.value = aiBuilder.getModel ? aiBuilder.getModel() : 'qwen2.5:3b';
  }

  document.getElementById('btn-build').addEventListener('click', async () => {
    builderOutputEl.textContent = 'Building…';
    builderConfirmEl.textContent = '';
    const modelEl2 = document.getElementById('builder-model');
    const model = modelEl2 ? modelEl2.value.trim() : undefined;
    aiBuilder.setPrompt(aiPromptEl.value);
    if (model && typeof aiBuilder.setModel === 'function') aiBuilder.setModel(model);
    const result = await aiBuilder.build();
    if (result.ok && result.circuit) {
      const limitStatus = app.getQubitLimitStatus(result.circuit.numQubits);
      if (!limitStatus.allowed) {
        builderOutputEl.textContent = `Build refused: ${result.circuit.numQubits} qubits exceeds browser limit of ${limitStatus.maxQubits}.`;
        return;
      }
      app.applyCircuit(result.circuit);
      app.draw();
      if (typeof renderInspector === 'function') renderInspector();
      if (codeEl) codeEl.value = app.serialize();
      builderOutputEl.textContent = 'Circuit applied to editor.';
      builderConfirmEl.textContent = `Model: ${result.model || 'default'} ${result.cacheHit !== undefined ? (result.cacheHit ? ' • cache hit' : ' • cache miss') : ''}`;
    } else {
      builderOutputEl.textContent = 'Build failed: ' + (result.error || 'unknown error');
    }
  });
}

export { initAIViews as browserUiAi };