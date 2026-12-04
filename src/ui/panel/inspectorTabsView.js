export function initInspectorTabsView(app, tabStripEl, inspectorContentEl, { renderState, renderBloch, renderHistogram, renderDebugger, setBoundary }) {
  let activeTab = 'state';
  function activeContentEl() {
    if (activeTab === 'state') return inspectorContentEl;
    if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
      return document.getElementById('tab-' + activeTab) || inspectorContentEl;
    }
    return inspectorContentEl;
  }
  function renderInspector() {
    if (!app.currentCircuit) {
      inspectorContentEl.textContent = 'No state yet.';
      return;
    }
    if (activeTab === 'state') {
      if (setBoundary) { setBoundary({ step: app.getCurrentStep() }); }
      renderState();
      if (renderHistogram) { renderHistogram(); }
    } else if (activeTab === 'bloch') {
      renderBloch(activeContentEl());
    } else if (activeTab === 'debugger') {
      renderDebugger(activeContentEl());
    }
    app.draw();
  }
  tabStripEl.addEventListener('click', (ev) => {
    const tab = ev.target.closest('.tab[data-tab]');
    if (!tab || tab.classList.contains('tab-more')) return;
    tabStripEl.querySelectorAll('.tab:not(.tab-more)').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    activeTab = tab.dataset.tab;
    renderInspector();
  });
  app.onInspector(() => { renderInspector(); });
  // Charts size themselves from the panel, so redraw when it is resized or first shown.
  if (typeof ResizeObserver !== 'undefined' && inspectorContentEl && typeof inspectorContentEl.getBoundingClientRect === 'function') {
    let lastWidth = 0;
    new ResizeObserver(() => {
      const width = Math.round(inspectorContentEl.getBoundingClientRect().width);
      if (width > 0 && width !== lastWidth) { lastWidth = width; renderInspector(); }
    }).observe(inspectorContentEl);
  }
  return { renderInspector, getActiveTab: () => activeTab, setActiveTab: (v) => { activeTab = v; } };
}

export { initInspectorTabsView as inspectorTabsView };
