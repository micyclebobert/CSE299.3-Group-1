// =============================================================================
// src/ui/details/basisCardView.js
// -----------------------------------------------------------------------------
// Thin DOM renderer for the basis-state Details card (see basisCard.js).
// =============================================================================

import { el, add, section, button, termLine } from './detailsDom.js';

export function renderBasisCard(root, model, { doc, onClear }) {
  add(root, el(doc, 'div', 'details-title', `Basis state ${model.title}`));
  const bits = section(doc, 'Row values (1-bits are highlighted on the canvas)', 'bit-order');
  add(bits, el(doc, 'div', 'details-mono', model.bits.map((b) => `q${b.row}=${b.value}`).join('  ')));
  add(root, bits);
  const amp = section(doc, 'At the current step');
  if (!model.available) add(amp, el(doc, 'div', 'small details-none', 'No state available for this step.'));
  else {
    add(amp, termLine(doc, 'amplitude', 'amplitude', model.amplitude),
      el(doc, 'div', 'details-mono', `|amplitude| = ${model.magnitude.toFixed(4)}`),
      termLine(doc, 'phase', 'phase', model.phase),
      termLine(doc, 'probability', 'probability', model.probability));
  }
  add(root, amp);
  add(root, button(doc, 'Clear highlight', onClear, { title: 'Stop highlighting this basis state' }));
}

export const basisCardView = Object.freeze({
  renderBasisCard,
});
