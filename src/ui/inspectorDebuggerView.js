// =============================================================================
// src/ui/inspectorDebuggerView.js
// -----------------------------------------------------------------------------
// DOM view: debugger transport, timeline scrubber, breakpoint list and
// breakpoint predicates rendered inside the Inspector panel as the "Debugger"
// tab, alongside State and Bloch Spheres. Imported exclusively by browserApp.js.
// =============================================================================

import { initDebuggerPredicates } from './browser-ui-debugger-predicates.js';

export function initInspectorDebuggerView(app, defaultEl) {
  let timelineEl;
  let stepCurrentEl;
  let stepTotalEl;
  let breakpointListEl;

  function refreshTimeline() {
    const max = app.getTimelineMax();
    if (timelineEl) {
      timelineEl.max = String(max);
      timelineEl.value = String(app.getDebuggerStep());
    }
    if (stepCurrentEl) stepCurrentEl.textContent = app.getDebuggerStep();
    if (stepTotalEl) stepTotalEl.textContent = app.getDebuggerTotal();
    refreshBreakpoints();
  }

  function refreshBreakpoints() {
    if (!breakpointListEl) return;
    breakpointListEl.textContent = '';
    for (const bp of app.getBreakpointsWithStatus()) {
      const row = document.createElement('div');
      row.className = 'breakpoint-row' + (bp.active ? ' breakpoint-active' : '');
      row.textContent = 'Step ' + bp.column;
      breakpointListEl.appendChild(row);
    }
  }

  function el(tag, opts) {
    const e = document.createElement(tag);
    if (opts && opts.id !== undefined) e.setAttribute('id', opts.id);
    if (opts && opts.className) e.className = opts.className;
    if (opts && opts.text !== undefined) e.textContent = opts.text;
    if (opts && opts.onclick) e.addEventListener('click', opts.onclick);
    if (opts && opts.attrs) {
      for (const [key, value] of Object.entries(opts.attrs)) e.setAttribute(key, value);
    }
    return e;
  }

  function button(label, onclick) {
    return el('button', { text: label, onclick });
  }

  function renderDebugger(targetEl = defaultEl) {
    const inspectorEl = targetEl;
    inspectorEl.innerHTML = '';

    inspectorEl.appendChild(el('div', { className: 'panel-title', text: 'Debugger' }));

    const toolbar = el('div', { className: 'toolbar' });

    toolbar.appendChild(el('span', { className: 'small', text: 'Step ' }));
    stepCurrentEl = el('span', { id: 'step-current', text: '0' });
    toolbar.appendChild(stepCurrentEl);
    toolbar.appendChild(el('span', { className: 'small', text: '/' }));
    stepTotalEl = el('span', { id: 'step-total', text: '0' });
    toolbar.appendChild(stepTotalEl);

    toolbar.appendChild(button('Prev', () => { app.stepPrevious(); app.draw(); refreshTimeline(); }));
    toolbar.appendChild(button('Step', () => { app.stepDebugger(); app.draw(); refreshTimeline(); }));
    toolbar.appendChild(button('Play/Pause', () => { app.playPause(); app.draw(); refreshTimeline(); }));
    toolbar.appendChild(button('Run', () => { app.simulate(); app.draw(); refreshTimeline(); }));
    toolbar.appendChild(button('Run to Prev BP', () => { app.runToPreviousBreakpoint(); app.draw(); refreshTimeline(); }));
    toolbar.appendChild(button('Run to BP', () => { app.runToBreakpoint(); app.draw(); refreshTimeline(); }));

    toolbar.appendChild(el('label', { className: 'toolbar-label', text: 'Breakpoint step:' }));
    const bpInput = el('input', { id: 'bp-step', attrs: { type: 'number', value: '0', min: '0', style: 'width:50px', 'aria-label': 'Breakpoint step index' } });
    toolbar.appendChild(bpInput);
    toolbar.appendChild(button('Toggle BP', () => {
      const col = parseInt(bpInput.value, 10) || 0;
      app.toggleBreakpoint(col);
      app.draw();
      refreshTimeline();
    }));

    toolbar.appendChild(el('label', { className: 'toolbar-label', text: 'Timeline:' }));
    timelineEl = el('input', { id: 'timeline-scrub', attrs: { type: 'range', min: '0', max: '0', style: 'width:150px', 'aria-label': 'Timeline scrubber' } });
    timelineEl.addEventListener('input', (ev) => {
      const max = parseInt(timelineEl.max, 10) || 0;
      let value = parseInt(timelineEl.value, 10);
      if (!Number.isFinite(value) || value < 0) value = 0;
      if (value > max) value = max;
      timelineEl.value = value;
      app.seekDebugger(value);
      app.draw();
      refreshTimeline();
    });
    toolbar.appendChild(timelineEl);

    inspectorEl.appendChild(toolbar);

    breakpointListEl = el('div', { id: 'breakpoint-list', className: 'breakpoint-list' });
    inspectorEl.appendChild(breakpointListEl);
    inspectorEl.appendChild(el('div', { className: 'small', text: 'Step k = state after column k-1; breakpoint at step k halts before column k.' }));

    // Breakpoint predicates (V-10), rendered inside the Debugger tab.
    const predicateContainerEl = el('div', { id: 'bp-predicates', className: 'ai-section', attrs: { style: 'margin-top:6px;' } });
    predicateContainerEl.appendChild(el('div', { className: 'panel-title', text: 'Breakpoint Predicates' }));

    const row1 = el('div', { className: 'row' });
    row1.appendChild(el('label', { className: 'toolbar-label', text: 'ID:' }));
    row1.appendChild(el('input', { id: 'bp-predicate-id', attrs: { type: 'text', value: '', style: 'width:80px', 'aria-label': 'Predicate breakpoint id' } }));
    row1.appendChild(el('label', { className: 'toolbar-label', text: 'Type:' }));
    const typeEl = el('select', { id: 'bp-predicate-type', attrs: { style: 'width:120px' } });
    for (const [value, label] of [['prob-gt', 'Probability > threshold'], ['prob-lt', 'Probability < threshold'], ['step-eq', 'Step equals']]) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      typeEl.appendChild(option);
    }
    row1.appendChild(typeEl);
    row1.appendChild(el('label', { className: 'toolbar-label', text: 'Threshold:' }));
    row1.appendChild(el('input', { id: 'bp-predicate-threshold', attrs: { type: 'number', value: '0.5', step: '0.01', style: 'width:60px', 'aria-label': 'Predicate threshold' } }));
    predicateContainerEl.appendChild(row1);

    const row2 = el('div', { className: 'row' });
    row2.appendChild(el('button', { id: 'bp-add-predicate', text: 'Add Predicate' }));
    row2.appendChild(el('button', { id: 'bp-enable-predicate', text: 'Enable' }));
    row2.appendChild(el('button', { id: 'bp-disable-predicate', text: 'Disable' }));
    row2.appendChild(el('button', { id: 'bp-remove-predicate', text: 'Remove' }));
    row2.appendChild(el('button', { id: 'bp-clear-all-predicates', text: 'Clear All Predicates' }));
    predicateContainerEl.appendChild(row2);

    predicateContainerEl.appendChild(el('div', { id: 'bp-predicate-list', className: 'breakpoint-list', attrs: { style: 'margin-top:4px;' } }));

    inspectorEl.appendChild(predicateContainerEl);

    initDebuggerPredicates(app, predicateContainerEl);

    refreshTimeline();
  }

  return { renderDebugger };
}

export { initInspectorDebuggerView as inspectorDebuggerView };
