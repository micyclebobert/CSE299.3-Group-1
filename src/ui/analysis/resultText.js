// =============================================================================
// src/ui/analysis/resultText.js
// -----------------------------------------------------------------------------
// Plain-text rendering of a Result for the card's Copy button. Pure.
// =============================================================================

export function resultText(result) {
  const lines = [`${result.title} (${result.scopeText})`, result.summary];
  for (const s of result.sections) {
    lines.push('', s.heading);
    if (s.text !== undefined) lines.push(s.text);
    else if (s.items) lines.push(...s.items.map((i) => `- ${i}`));
    else if (s.table) { lines.push(s.table.columns.join('\t')); for (const r of s.table.rows) lines.push(r.join('\t')); }
  }
  return lines.filter((l, i) => l !== '' || i > 0).join('\n').trim();
}
