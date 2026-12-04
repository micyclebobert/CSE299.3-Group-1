// =============================================================================
// src/ui/canvas/DebugBar.js
// -----------------------------------------------------------------------------
// Floating debug bar docked at the top-centre of the editor: transport buttons
// (each runs a registered command), a scrubber with tick marks for breakpoints
// and state-changing steps, and a "step k / N" readout. DOM access goes through
// the injected doc; all state comes from app.getTransportInfo().
// =============================================================================

export const DEBUG_BAR_BUTTONS = [
  ['debug.restart', '⏮', 'restart'],
  ['debug.stepPrevious', '←', 'back'],
  ['debug.playPause', '▶', 'play'],
  ['debug.step', '→', 'step'],
  ['debug.runToEnd', '⏭', 'end'],
  ['debug.runToBreakpoint', '⏩', 'breakpoint'],
];

export function tickPercent(step, total) {
  return total > 0 ? Math.min(100, Math.max(0, (step / total) * 100)) : 0;
}

export function DebugBar(rootEl, registry, app, { doc = document } = {}) {
  const make = (tag, className, text) => {
    const el = doc.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const buttons = {};
  const bar = make('div', 'debug-bar');
  for (const [id, glyph, key] of DEBUG_BAR_BUTTONS) {
    const b = make('button', 'icon-btn debug-bar-btn', glyph);
    b.id = `debug-btn-${key}`;
    b.type = 'button';
    const shortcut = registry.shortcut(id);
    b.title = shortcut ? `${registry.get(id).title} (${shortcut})` : registry.get(id).title;
    b.setAttribute('aria-label', registry.get(id).title);
    b.addEventListener('click', () => { registry.run(id, {}); });
    buttons[key] = b;
    bar.appendChild(b);
  }
  const track = make('div', 'debug-track');
  const ticks = make('div', 'debug-ticks');
  const scrub = make('input', 'debug-scrub');
  scrub.id = 'debug-scrub';
  scrub.type = 'range';
  scrub.min = '0';
  scrub.max = '0';
  scrub.value = '0';
  scrub.setAttribute('aria-label', 'Debugger timeline scrubber');
  scrub.title = 'Drag, or use the arrow keys, to move between steps';
  scrub.addEventListener('input', () => {
    const max = Number(scrub.max) || 0;
    const value = Math.min(max, Math.max(0, Math.floor(Number(scrub.value)) || 0));
    app.seekDebugger(value);
  });
  track.appendChild(ticks);
  track.appendChild(scrub);
  bar.appendChild(track);
  const label = make('span', 'debug-step-label', 'step 0 / 0');
  label.id = 'debug-step-label';
  bar.appendChild(label);
  const paused = make('span', 'debug-paused');
  paused.id = 'debug-paused';
  bar.appendChild(paused);
  rootEl.appendChild(bar);

  let tickKey = '';
  function drawTicks(info) {
    const key = `${info.total}|${info.changed.join(',')}|${info.breakpoints.join(',')}`;
    if (key === tickKey) return;
    tickKey = key;
    ticks.textContent = '';
    const add = (step, cls) => {
      const t = make('span', `debug-tick ${cls}`);
      t.style.left = `${tickPercent(step, info.total)}%`;
      t.dataset.step = String(step);
      t.title = cls === 'debug-tick-bp' ? `Breakpoint at step ${step}` : `Step ${step} changes the state`;
      ticks.appendChild(t);
    };
    for (const step of info.changed) add(step, 'debug-tick-changed');
    for (const step of info.breakpoints) add(step, 'debug-tick-bp');
  }

  function refresh() {
    const info = app.getTransportInfo();
    rootEl.hidden = !info.available;
    if (!info.available) return info;
    scrub.max = String(info.total);
    scrub.value = String(info.step);
    label.textContent = info.label ?? `step ${info.step} / ${info.total}`;
    paused.textContent = info.paused ?? '';
    buttons.play.textContent = info.playing ? '⏸' : '▶';
    buttons.restart.disabled = info.atStart;
    buttons.back.disabled = info.atStart;
    buttons.step.disabled = info.atEnd;
    buttons.end.disabled = info.atEnd;
    buttons.breakpoint.disabled = info.atEnd;
    drawTicks(info);
    return info;
  }
  refresh();
  return { refresh, buttons, scrub, label, paused, ticks };
}
