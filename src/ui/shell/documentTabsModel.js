// =============================================================================
// src/ui/shell/documentTabsModel.js
// -----------------------------------------------------------------------------
// Pure model of the editor tab strip. Tabs are: an optional Welcome tab, one
// frozen tab per parent document (outermost first) and the current document.
// Subcircuit edits push the parent; closing the child pops back to it.
// Returns the tab list plus a "Main › Oracle" breadcrumb (empty at top level).
// =============================================================================

export const WELCOME_TAB = 'welcome';
export const DOC_TAB = 'doc';
const parentTabId = (index) => `parent-${index}`;

export function parseParentTab(id) {
  const m = /^parent-(\d+)$/.exec(String(id));
  return m ? Number(m[1]) : null;
}

const nameOf = (doc) => (doc && (doc.name || doc.label) ? doc.name || doc.label : 'Untitled');

export function documentTabsModel({ welcomeOpen, active, stack, current }) {
  const tabs = [];
  if (welcomeOpen) tabs.push({ id: WELCOME_TAB, label: 'Welcome', closable: true, dirty: false, active: active === WELCOME_TAB });
  stack.forEach((doc, i) => tabs.push({ id: parentTabId(i), label: nameOf(doc), closable: false, dirty: false, active: false }));
  tabs.push({
    id: DOC_TAB, label: nameOf(current), closable: stack.length > 0, dirty: Boolean(current && current.dirty),
    active: active === DOC_TAB,
  });
  const breadcrumb = stack.length === 0 ? '' : [...stack.map((d, i) => (i === 0 && !d.name && !d.label ? 'Main' : nameOf(d))), nameOf(current)].join(' › ');
  return { tabs, breadcrumb };
}
