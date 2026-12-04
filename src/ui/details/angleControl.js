// =============================================================================
// src/ui/details/angleControl.js
// -----------------------------------------------------------------------------
// Pure helpers for the θ editor: π-fraction presets, rad/deg conversion and
// clamping to a gate's allowed range. No DOM.
// =============================================================================

import { formatPhase } from './formatComplex.js';

export const TWO_PI = 2 * Math.PI;

const PRESET_RADIANS = [-Math.PI, -Math.PI / 2, -Math.PI / 4, Math.PI / 4, Math.PI / 2, Math.PI];

export function thetaPresets() {
  return PRESET_RADIANS.map((rad) => ({ rad, label: formatPhase(rad).replace('-', '−') }));
}

export function toDisplay(rad, unit) { return unit === 'deg' ? (rad * 180) / Math.PI : rad; }
export function fromDisplay(value, unit) { return unit === 'deg' ? (value * Math.PI) / 180 : value; }

export function clampTheta(rad, bounds) {
  const min = bounds ? bounds.min : -TWO_PI;
  const max = bounds ? bounds.max : TWO_PI;
  return Math.min(max, Math.max(min, rad));
}

// "π/2 (1.5708 rad)" or "90°" style text for the current angle in the chosen unit.
export function formatAngle(rad, unit) {
  return unit === 'deg' ? `${Number(toDisplay(rad, 'deg').toFixed(2))}°` : `${formatPhase(rad)}`;
}

// Parses the number-box text in `unit` into radians; null when it is not a finite number.
export function parseAngle(text, unit) {
  const value = Number.parseFloat(text);
  return Number.isFinite(value) ? fromDisplay(value, unit) : null;
}

export const angleControl = Object.freeze({
  TWO_PI,
  thetaPresets,
  toDisplay,
  fromDisplay,
  clampTheta,
  formatAngle,
  parseAngle,
});
