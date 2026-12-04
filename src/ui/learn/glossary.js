// =============================================================================
// src/ui/learn/glossary.js
// -----------------------------------------------------------------------------
// Pure term table for the hover definitions, plus markTerm() which tags an
// existing DOM node as a glossary term (dotted underline, tooltip on hover or
// focus; see GlossaryTip). Definitions are plain language, UI-side only.
// =============================================================================

export const glossary = Object.freeze({
  amplitude: { term: 'Amplitude', definition: 'A complex number attached to each basis state. Its squared magnitude is the probability of that outcome.' },
  phase: { term: 'Phase', definition: 'The angle of an amplitude in the complex plane. It does not change a single probability, but it decides how amplitudes interfere.' },
  probability: { term: 'Probability', definition: 'The chance a measurement gives this outcome: the squared magnitude of its amplitude. All probabilities add up to 1.' },
  superposition: { term: 'Superposition', definition: 'A state with non-zero amplitude on more than one basis state, such as (|0⟩ + |1⟩)/√2.' },
  entanglement: { term: 'Entanglement', definition: 'Qubits whose joint state cannot be written as separate states per qubit. Measuring one tells you about the others.' },
  purity: { term: 'Purity', definition: 'How definite a single qubit is on its own: 1 for a pure state (Bloch vector on the sphere), lower when it is entangled with other qubits.' },
  'linear-entropy': { term: 'Linear entropy', definition: 'S_L = 1 − |r|² for a qubit with Bloch vector r, scaled so 0 is pure and 0.5 is maximally entangled.' },
  'bloch-vector': { term: 'Bloch vector', definition: 'The (x, y, z) arrow for one qubit. Up is |0⟩, down is |1⟩, the equator is an equal superposition. A shorter arrow means the qubit is mixed.' },
  'bit-order': { term: 'Little-endian bit order', definition: 'Row 0 is the least significant bit of a basis label: in |q2 q1 q0⟩ the row 0 bit is written last.' },
  column: { term: 'Column / step', definition: 'Gates in one column act at the same step on different rows. The debugger step n means the first n columns have been applied.' },
});

export function glossaryEntry(key) {
  return Object.prototype.hasOwnProperty.call(glossary, key) ? glossary[key] : null;
}

// Tags `node` as a glossary term; returns the node. Unknown keys leave it untouched.
export function markTerm(node, key) {
  if (!glossaryEntry(key)) return node;
  node.className = node.className ? `${node.className} gloss` : 'gloss';
  if (!node.dataset) node.dataset = {};
  node.dataset.term = key;
  node.setAttribute('tabindex', '0');
  return node;
}

// A new <span class="gloss"> reading `label` (defaults to the term name).
export function termSpan(doc, key, label) {
  const span = doc.createElement('span');
  span.textContent = label ?? (glossaryEntry(key) ? glossary[key].term : key);
  return markTerm(span, key);
}
