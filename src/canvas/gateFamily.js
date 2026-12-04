// =============================================================================
// src/canvas/gateFamily.js
// -----------------------------------------------------------------------------
// Gate family lookup shared by the canvas and the palette: single-qubit, phase,
// rotation, multi-qubit and subcircuit. Maps a gate name to a family and a family
// to the theme colour key. Pure; no DOM.
// =============================================================================

const FAMILY_BY_NAME = Object.freeze({
  I: 'single', X: 'single', Y: 'single', Z: 'single', H: 'single',
  S: 'phase', T: 'phase',
  Rx: 'rotation', Ry: 'rotation', Rz: 'rotation', Cu1: 'rotation',
  CNOT: 'multi', CZ: 'multi', SWAP: 'multi', Toffoli: 'multi',
});

const THEME_KEY = Object.freeze({
  single: 'gateSingle',
  phase: 'gatePhase',
  rotation: 'gateRotation',
  multi: 'gateMulti',
  subcircuit: 'gateSubcircuit',
});

export function gateFamily(name, isSubcircuit = false) {
  if (isSubcircuit) return 'subcircuit';
  return Object.prototype.hasOwnProperty.call(FAMILY_BY_NAME, name) ? FAMILY_BY_NAME[name] : 'single';
}

export function gateFamilyThemeKey(family) {
  return THEME_KEY[family] ?? THEME_KEY.single;
}

export function gateFamilyColor(theme, name, isSubcircuit = false) {
  return theme[gateFamilyThemeKey(gateFamily(name, isSubcircuit))] ?? theme.gateStroke;
}

export function gateFamilyNames() {
  return Object.keys(THEME_KEY);
}
