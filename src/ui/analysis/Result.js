// =============================================================================
// src/ui/analysis/Result.js
// -----------------------------------------------------------------------------
// Analysis result shape + normalizer. Section body is exactly one of
// text (string), items (string[]) or table ({columns:string[], rows:string[][]}).
//   { id, title, scopeText, source:'local'|'ai', status:'ok'|'error'|'pending',
//     summary, sections:[{heading, text|items|table, collapsed?}], highlights:{rows,columns},
//     actions:[{label, title?, run:()=>void}] }  (actions are buttons on the result card)
// =============================================================================

const SOURCES = ['local', 'ai'];
const STATUSES = ['ok', 'error', 'pending'];
const str = (x) => (x === undefined || x === null ? '' : String(x));
const ints = (list) => (Array.isArray(list) ? [...new Set(list.filter((n) => Number.isInteger(n) && n >= 0))].sort((a, b) => a - b) : []);

function normalizeSection(s) {
  if (!s || typeof s !== 'object') return null;
  const out = { heading: str(s.heading) };
  if (s.collapsed === true) out.collapsed = true;
  if (s.table && Array.isArray(s.table.columns) && Array.isArray(s.table.rows)) {
    out.table = { columns: s.table.columns.map(str), rows: s.table.rows.filter(Array.isArray).map((r) => r.map(str)) };
  } else if (Array.isArray(s.items)) out.items = s.items.map(str);
  else if (s.text !== undefined) out.text = str(s.text);
  else return null;
  return out;
}

export const Result = Object.freeze({
  sources: SOURCES,
  statuses: STATUSES,

  // Coerces arbitrary input (e.g. AI output) into a valid Result; never throws.
  normalize(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const highlights = r.highlights ?? {};
    return {
      id: str(r.id),
      title: str(r.title),
      scopeText: str(r.scopeText),
      source: SOURCES.includes(r.source) ? r.source : 'local',
      status: STATUSES.includes(r.status) ? r.status : 'ok',
      summary: str(r.summary),
      sections: (Array.isArray(r.sections) ? r.sections : []).map(normalizeSection).filter(Boolean),
      highlights: { rows: ints(highlights.rows), columns: ints(highlights.columns) },
      actions: (Array.isArray(r.actions) ? r.actions : []).filter((a) => a && typeof a.label === 'string' && typeof a.run === 'function').map((a) => (typeof a.title === 'string' && a.title ? { label: a.label, title: a.title, run: a.run } : { label: a.label, run: a.run })),
    };
  },

  // List of problems; empty means the value already is a valid Result.
  validate(raw) {
    const errors = [];
    if (!raw || typeof raw !== 'object') return ['result must be an object'];
    if (typeof raw.id !== 'string' || !raw.id) errors.push('id must be a non-empty string');
    if (typeof raw.title !== 'string') errors.push('title must be a string');
    if (!SOURCES.includes(raw.source)) errors.push('source must be local or ai');
    if (!STATUSES.includes(raw.status)) errors.push('status must be ok, error or pending');
    if (typeof raw.summary !== 'string') errors.push('summary must be a string');
    if (!Array.isArray(raw.sections)) errors.push('sections must be an array');
    else raw.sections.forEach((s, i) => { if (!normalizeSection(s)) errors.push(`section ${i} needs text, items or table`); });
    if (!raw.highlights || !Array.isArray(raw.highlights.rows) || !Array.isArray(raw.highlights.columns)) errors.push('highlights needs rows[] and columns[]');
    return errors;
  },

  error(id, title, message, scopeText = '') {
    return Result.normalize({ id, title, scopeText, status: 'error', summary: message });
  },

  pending(id, title, scopeText = '') {
    return Result.normalize({ id, title, scopeText, status: 'pending', summary: 'Running…' });
  },
});
