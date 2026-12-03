// =============================================================================
// src/ui/BrowserUIDebuggerPredicates.js
// -----------------------------------------------------------------------------
// V-10: Breakpoint predicate creation/selection/enable/disable/clear-all UI.
// DOM-only. Wires predicate breakpoint controls to AppController methods
// (addPredicateBreakpoint/removePredicateBreakpoint/togglePredicateBreakpoint/
// setPredicateBreakpointEnabled/isPredicateBreakpointEnabled/getPredicateBreakpointIds/
// clearPredicateBreakpoints/clearAllBreakpoints).
// =============================================================================

export function initDebuggerPredicates(app, containerEl) {
  // Scope to the container so a not-yet-attached panel still wires up.
  const find = (id) => (containerEl && typeof containerEl.querySelector === 'function'
    ? containerEl.querySelector('#' + id)
    : document.getElementById(id));
  const idEl = find('bp-predicate-id');
  const typeEl = find('bp-predicate-type');
  const thresholdEl = find('bp-predicate-threshold');
  const btnAdd = find('bp-add-predicate');
  const btnEnable = find('bp-enable-predicate');
  const btnDisable = find('bp-disable-predicate');
  const btnRemove = find('bp-remove-predicate');
  const btnClearAll = find('bp-clear-all-predicates');
  const listEl = find('bp-predicate-list');

  if (!containerEl || !idEl || !typeEl || !thresholdEl || !btnAdd ||
      !btnEnable || !btnDisable || !btnRemove || !btnClearAll || !listEl) {
    return { refresh: () => {} };
  }

  let selectedId = null;

  function predicateForType(type, threshold) {
    const thr = Number(threshold);
    switch (type) {
      case 'prob-gt':
        return (re, im) => {
          for (let i = 0; i < re.length; i += 1) {
            const p = re[i] * re[i] + im[i] * im[i];
            if (p > thr) return true;
          }
          return false;
        };
      case 'prob-lt':
        return (re, im) => {
          for (let i = 0; i < re.length; i += 1) {
            const p = re[i] * re[i] + im[i] * im[i];
            if (p < thr && p > 0) return true;
          }
          return false;
        };
      case 'step-eq':
        return (re, im, step) => step === Math.floor(thr);
      default:
        return () => false;
    }
  }

  function render() {
    listEl.textContent = '';
    const ids = app.getPredicateBreakpointIds();
    for (const id of ids) {
      const enabled = app.isPredicateBreakpointEnabled(id);
      const row = document.createElement('div');
      row.className = 'breakpoint-row' + (enabled ? '' : ' breakpoint-disabled');
      row.textContent = `${id} (${enabled ? 'enabled' : 'disabled'})`;
      row.style.cursor = 'pointer';
      row.addEventListener('click', () => {
        selectedId = id;
        idEl.value = id;
        refreshButtons();
      });
      listEl.appendChild(row);
    }
    refreshButtons();
  }

  function refreshButtons() {
    const hasSelected = selectedId !== null;
    btnEnable.disabled = !hasSelected || app.isPredicateBreakpointEnabled(selectedId);
    btnDisable.disabled = !hasSelected || !app.isPredicateBreakpointEnabled(selectedId);
    btnRemove.disabled = !hasSelected;
  }

  btnAdd.addEventListener('click', () => {
    const id = idEl.value.trim();
    if (!id) { app.setStatus('Predicate id is required.'); return; }
    const type = typeEl.value;
    const threshold = thresholdEl.value;
    const predicate = predicateForType(type, threshold);
    const added = app.addPredicateBreakpoint(id, predicate);
    if (added) {
      selectedId = id;
      render();
      app.notify();
    } else {
      app.setStatus(`Predicate '${id}' already exists.`);
    }
  });

  btnEnable.addEventListener('click', () => {
    if (!selectedId) return;
    app.setPredicateBreakpointEnabled(selectedId, true);
    render();
  });

  btnDisable.addEventListener('click', () => {
    if (!selectedId) return;
    app.setPredicateBreakpointEnabled(selectedId, false);
    render();
  });

  btnRemove.addEventListener('click', () => {
    if (!selectedId) return;
    app.removePredicateBreakpoint(selectedId);
    selectedId = null;
    idEl.value = '';
    render();
  });

  btnClearAll.addEventListener('click', () => {
    app.clearPredicateBreakpoints();
    selectedId = null;
    idEl.value = '';
    render();
  });

  render();
  return { refresh: render };
}

export { initDebuggerPredicates as debuggerPredicates };
export { initDebuggerPredicates as BrowserUIDebuggerPredicates };
