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
  Toffoli: '\u2297',
});

export const gateSymbols = GATE_SYMBOLS;

export function gateSymbol(name) {
  return Object.prototype.hasOwnProperty.call(GATE_SYMBOLS, name) ? GATE_SYMBOLS[name] : null;
}

export function hasSpecialSymbol(name) {
  return Object.prototype.hasOwnProperty.call(GATE_SYMBOLS, name);
}