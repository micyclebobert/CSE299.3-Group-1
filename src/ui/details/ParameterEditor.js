// =============================================================================
// src/ui/details/ParameterEditor.js
// -----------------------------------------------------------------------------
// θ editor for a parameterized gate: slider (live preview while dragging, one
// undo step per drag), π-fraction presets, numeric box and a rad/deg toggle.
// Edits go through the injected `apply(rad)` / gesture callbacks only.
// =============================================================================

import { el, add, button, section } from './_detailsDom.js';
import { thetaPresets, toDisplay, clampTheta, parseAngle, formatAngle } from './_angleControl.js';

const PREVIEW_DELAY_MS = 40;

// opts: { doc, parameter, unit, onUnit, apply(rad) -> {conflict}, beginGesture, endGesture, onTheta(rad), timers }
export function ParameterEditor(opts) {
  const { doc, parameter, apply, beginGesture, endGesture, onTheta, onUnit } = opts;
  const timers = opts.timers ?? { set: (fn, ms) => globalThis.setTimeout(fn, ms), clear: (id) => globalThis.clearTimeout(id) };
  let unit = opts.unit ?? 'rad';
  let theta = parameter.thetaRad;
  let pending = null;
  let timer = null;
  let scheduled = false;
  let dragging = false;
  const bounds = { min: parameter.min, max: parameter.max };

  const root = section(doc, 'Parameter θ');
  const slider = el(doc, 'input', 'details-slider');
  slider.type = 'range';
  slider.min = String(bounds.min);
  slider.max = String(bounds.max);
  slider.step = '0.01';
  slider.setAttribute('aria-label', 'Angle theta slider');
  slider.title = 'Drag to change θ with a live preview; the whole drag is one undo step';
  const number = el(doc, 'input', 'details-number');
  number.type = 'number';
  number.step = 'any';
  number.setAttribute('aria-label', 'Angle theta value');
  number.title = 'Type θ in the selected unit and press Enter to apply';
  const unitBtn = button(doc, unit, () => {
    unit = unit === 'deg' ? 'rad' : 'deg';
    if (onUnit) onUnit(unit);
    show();
  }, { className: 'details-unit' });
  const readout = el(doc, 'span', 'small details-angle');

  function show() {
    slider.value = String(theta);
    number.value = String(Number(toDisplay(theta, unit).toFixed(4)));
    unitBtn.textContent = unit;
    unitBtn.title = `Angle unit: ${unit === 'deg' ? 'degrees' : 'radians'}. Click to switch to ${unit === 'deg' ? 'radians' : 'degrees'}`;
    readout.textContent = formatAngle(theta, unit === 'deg' ? 'rad' : 'deg');
    readout.title = `The same angle in ${unit === 'deg' ? 'radians' : 'degrees'}`;
  }

  function flush() {
    if (timer !== null) { timers.clear(timer); timer = null; }
    scheduled = false;
    if (pending === null) return;
    const value = pending;
    pending = null;
    apply(value);
  }

  function preview(rad) {
    theta = clampTheta(rad, bounds);
    pending = theta;
    show();
    if (onTheta) onTheta(theta);
    if (scheduled) return;
    scheduled = true;
    timer = timers.set(() => { scheduled = false; timer = null; flush(); }, PREVIEW_DELAY_MS);
  }

  slider.addEventListener('input', () => {
    if (!dragging) { dragging = true; beginGesture(); }
    preview(Number.parseFloat(slider.value));
  });
  slider.addEventListener('change', () => {
    flush();
    if (dragging) { dragging = false; endGesture(); }
  });
  number.addEventListener('change', () => {
    const rad = parseAngle(number.value, unit);
    if (rad === null) { show(); return; }
    theta = clampTheta(rad, bounds);
    if (onTheta) onTheta(theta);
    show();
    apply(theta);
  });

  const presets = el(doc, 'div', 'details-presets');
  for (const p of thetaPresets()) {
    add(presets, button(doc, p.label, () => { theta = clampTheta(p.rad, bounds); if (onTheta) onTheta(theta); show(); apply(theta); }, { title: `Set θ to ${p.label}`, className: 'details-preset' }));
  }

  add(root, slider, add(el(doc, 'div', 'details-inline'), number, unitBtn, readout), presets);
  show();
  return { root, isDragging: () => dragging, flush };
}
