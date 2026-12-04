// =============================================================================
// src/ui/panel/codeEditorView.js
// -----------------------------------------------------------------------------
// Code tab JSON editor: live validation with an inline error line (no alerts),
// Enter applies the text, failures also go to the Output log through app.setStatus.
// Unapplied edits are never clobbered by an unrelated refresh.
// =============================================================================

// Returns null for valid JSON, else the parser's message.
export function describeJsonError(text) {
  try {
    JSON.parse(text);
    return null;
  } catch (err) {
    return err.message;
  }
}

export function codeEditorView(app, codeEl, { errorEl, onApplied, onCircuit } = {}) {
  let dirty = false;
  let lastCircuit = app.currentCircuit;
  codeEl.title = 'Circuit as JSON. Enter applies it, Shift+Enter inserts a new line; invalid JSON is flagged as you type, and a failed apply is also logged in Output';

  function showError(message) {
    if (!errorEl) return;
    errorEl.textContent = message ?? '';
    errorEl.hidden = !message;
  }

  app.onCode(() => {
    const circuit = app.currentCircuit;
    if (dirty && circuit === lastCircuit) return;
    lastCircuit = circuit;
    dirty = false;
    codeEl.value = app.serialize();
    showError(null);
    if (onCircuit) onCircuit();
  });

  codeEl.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' || ev.shiftKey) return;
    ev.preventDefault();
    const result = app.deserialize(codeEl.value);
    if (result.ok) {
      dirty = false;
      showError(null);
      app.draw();
      app.notify();
      if (onApplied) onApplied();
      return;
    }
    const message = (result.error === 'qubit limit exceeded' ? 'Import failed: ' : 'Invalid JSON: ') + result.error;
    showError(message);
    app.setStatus(message);
  });

  codeEl.addEventListener('input', () => {
    dirty = true;
    const error = describeJsonError(codeEl.value);
    showError(error === null ? null : `Invalid JSON: ${error}`);
  });

  return { showError, isDirty: () => dirty };
}
