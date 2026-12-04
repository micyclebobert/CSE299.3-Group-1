// =============================================================================
// src/canvas/gateSymbols.js
// -----------------------------------------------------------------------------
// Special canvas glyphs for gates that render as a symbol instead of a labelled
// rectangle. Pure data + lookup; no DOM. The palette keeps text labels, while
// the canvas placement layer and drag shadows use these glyphs.
// =============================================================================

export const GATE_SYMBOLS = Object.freeze({
  CNOT: '\u2295',
  CZ: 'Z',
  SWAP: '\u00d7',
  Toffoli: '\u2295',
});

export const gateSymbols = GATE_SYMBOLS;

// Palette glyphs mirror how the gate reads on the canvas (controls drawn as dots).
const PALETTE_GLYPHS = Object.freeze({
  CNOT: '\u2295',
  CZ: '\u25cfZ',
  SWAP: '\u00d7',
  Toffoli: '\u25cf\u25cf\u2295',
});

export function paletteGlyph(name) {
  return Object.prototype.hasOwnProperty.call(PALETTE_GLYPHS, name) ? PALETTE_GLYPHS[name] : null;
}

export function gateSymbol(name) {
  return Object.prototype.hasOwnProperty.call(GATE_SYMBOLS, name) ? GATE_SYMBOLS[name] : null;
}

export function hasSpecialSymbol(name) {
  return Object.prototype.hasOwnProperty.call(GATE_SYMBOLS, name);
}