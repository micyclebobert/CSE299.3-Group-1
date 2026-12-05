// =============================================================================
// src/ui/sidebar/libraryFilter.js
// -----------------------------------------------------------------------------
// Pure search over Library items ({ name, ... }) for the Library side-bar box.
// Case-insensitive substring match on the name; surrounding spaces are ignored.
// An empty query keeps every item. Returns a new array; never mutates input.
// =============================================================================

export function libraryFilter(items, query) {
  const needle = String(query ?? '').trim().toLowerCase();
  if (needle === '') return items.slice();
  return items.filter((it) => it.name.toLowerCase().includes(needle));
}
