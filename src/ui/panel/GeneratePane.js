// =============================================================================
// src/ui/panel/GeneratePane.js
// -----------------------------------------------------------------------------
// The "Generate circuit" pane: a multi-line prompt, a Generate button (also
// Ctrl/Cmd+Enter in the box) and its own result list. The pane only builds
// the controls; the panel decides what Generate does (onGenerate) and paints
// the cards into `results`.
// =============================================================================

import { elementFactory, paneShell } from './_domHelpers.js';

export const NO_MODEL_HINT = 'No model available: choose a provider/model or click the status chip to re-check';

export function GeneratePane({ doc, onGenerate }) {
  const make = elementFactory(doc);
  const { el, body } = paneShell(make, 'Generate circuit', 'insights-generate-pane');
  const prompt = make('textarea', 'insights-prompt');
  prompt.id = 'insights-prompt';
  prompt.rows = 3;
  prompt.placeholder = 'Describe a circuit, e.g. Bell state on 2 qubits (Ctrl+Enter to generate)';
  prompt.setAttribute('aria-label', 'Describe the circuit to generate');
  prompt.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (!button.disabled) onGenerate();
    }
  });
  const button = make('button', 'insights-run insights-run-ai insights-generate', 'Generate');
  button.type = 'button';
  button.id = 'insights-generate';
  button.dataset.analysis = 'generate';
  button.addEventListener('click', () => { onGenerate(); });
  const row = make('div', 'insights-generate-row');
  row.appendChild(button);
  const results = make('div', 'insights-results');
  results.setAttribute('aria-live', 'polite');
  for (const e of [prompt, row, results]) body.appendChild(e);

  // visible: the 'generate' analysis applies; ready: a model is available.
  function update({ visible, ready }) {
    el.style.display = visible ? '' : 'none';
    button.disabled = !ready;
    button.title = ready ? 'Generate a circuit from the description (Ctrl+Enter)' : NO_MODEL_HINT;
  }

  return { el, prompt, button, results, update };
}
