// =============================================================================
// src/ui/commands/registerLearnCommands.js
// -----------------------------------------------------------------------------
// Commands of the learning layer: Help: Welcome, back to the parent circuit,
// the Examples side bar and one "Open Example: ..." command per example.
// =============================================================================

export function registerLearnCommands(registry, { docTabs, examples, openExample, sidebar, showPanel }) {
  const add = (id, title, category, run, extra = {}) => registry.register({ id, title, category, run, ...extra });
  add('help.welcome', 'Help: Welcome', 'Help', () => { docTabs.openWelcome(); });
  add('doc.back', 'Back to Parent Circuit', 'File', () => { docTabs.back(); }, { when: () => docTabs.depth > 0 });
  if (examples.length === 0) return registry;
  add('view.sidebar.examples', 'Show Examples Side Bar', 'View', () => { showPanel('left'); sidebar.select('examples'); });
  for (const example of examples) {
    add(`examples.open.${example.id}`, `Open Example: ${example.title}`, 'Examples', () => { openExample(example); });
  }
  return registry;
}
