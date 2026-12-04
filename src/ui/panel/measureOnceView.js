// =============================================================================
// src/ui/panel/measureOnceView.js
// -----------------------------------------------------------------------------
// Shots tab "Measure once": one Born-rule sample at the current step (taken from a
// clone by the controller, so the shown state is not collapsed) and the last 10
// outcomes, newest first. DOM-only.
// =============================================================================

export function measureOnceView(app, { buttonEl, listEl, doc = typeof document === 'undefined' ? null : document }) {
  function render() {
    if (!listEl) return;
    listEl.textContent = '';
    const log = app.getMeasureLog();
    if (log.length === 0) {
      const none = doc.createElement('div');
      none.className = 'state-note';
      none.textContent = 'No measurement yet. "Measure once" samples a single outcome at the current step.';
      listEl.appendChild(none);
      return;
    }
    log.forEach((entry, i) => {
      const line = doc.createElement('div');
      line.className = i === 0 ? 'measure-line latest' : 'measure-line';
      line.textContent = `${entry.label}   (${app.describeStep ? app.describeStep(entry.step) : `after step ${entry.step}`})`;
      listEl.appendChild(line);
    });
  }
  if (buttonEl) buttonEl.addEventListener('click', () => { app.measureOnce(); render(); });
  return { render };
}
