// =============================================================================
// src/ui/sidebar/paletteButton.js
// -----------------------------------------------------------------------------
// Fills a gate palette button: the canvas glyph for symbol gates, the gate name,
// and a family attribute that CSS turns into a colour accent. DOM-only helper.
// =============================================================================

import { paletteGlyph } from '../../canvas/gateSymbols.js';
import { gateFamily } from '../../canvas/gateFamily.js';

export function decoratePaletteButton(btn, entry, doc = document) {
  btn.dataset.family = gateFamily(entry.name, entry.subcircuit === true);
  const glyph = paletteGlyph(entry.name);
  if (!glyph) {
    btn.textContent = entry.label;
    return;
  }
  const glyphEl = doc.createElement('span');
  glyphEl.className = 'palette-glyph';
  glyphEl.textContent = glyph;
  const nameEl = doc.createElement('span');
  nameEl.className = 'palette-name';
  nameEl.textContent = entry.label;
  btn.appendChild(glyphEl);
  btn.appendChild(nameEl);
}

export const paletteButton = Object.freeze({
  decoratePaletteButton,
});
