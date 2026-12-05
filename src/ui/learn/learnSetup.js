// =============================================================================
// src/ui/learn/learnSetup.js
// -----------------------------------------------------------------------------
// Wires the learning layer: editor document tabs, the Welcome tab, the Examples
// side-bar view and their commands. `examples` is the injected catalog (empty
// when src/examples/ is absent, in which case the Examples view and cards simply
// do not appear). Keeps the "What to look for" note of the most recent example
// for the Details summary card, valid until the document is replaced.
// =============================================================================

import { DocumentTabs } from '../shell/DocumentTabs.js';
import { WelcomeView } from './WelcomeView.js';
import { ExamplesView } from '../sidebar/ExamplesView.js';
import { welcomeStore } from './welcomeStore.js';
import { shortcutGroups } from './shortcutGroups.js';
import { registerLearnCommands } from '../commands/registerLearnCommands.js';

// onWelcomeChange(on) fires only when the Welcome tab is entered or left (not on every tab redraw).
export function learnSetup(app, { commands, library, examples = [], doc = document, storage = null, sidebar, showPanel, details = () => null, els, walkthroughs = () => [], openWalkthrough = () => {}, onWelcomeChange = () => {} }) {
  const store = welcomeStore(storage);
  let lesson = null;
  // Own record of Welcome visibility: Tabs flips the panel's `active` class before onActivate runs, so the class cannot show a change.
  let welcomeOn = false;

  const docTabs = DocumentTabs(els.strip, {
    doc, library, breadcrumbEl: els.breadcrumb, backEl: els.back,
    onActivate: (active) => {
      if (!els.welcome) return;
      const on = active === 'welcome';
      if (on !== welcomeOn) { welcomeOn = on; onWelcomeChange(on); }
      els.welcome.classList.toggle('active', on);
      if (on) welcome.render();
    },
  });

  async function openExample(example) {
    if (!(await library.openExample(example))) return false;
    lesson = { text: example.note, epoch: app.documentEpoch };
    docTabs.showDocument();
    const panel = details();
    if (panel) panel.refresh(true);
    return true;
  }

  const welcome = els.welcome ? WelcomeView(els.welcome, {
    doc, examples, store, walkthroughs, openWalkthrough, openExample,
    recent: () => library.listCircuits().map((c) => c.name).reverse(),
    shortcuts: () => shortcutGroups(commands),
    newCircuit: (n) => library.newCircuit(n),
    openRecent: (name) => library.openCircuit(name),
  }) : { render() {} };

  const examplesView = els.examples && examples.length > 0 ? ExamplesView(els.examples, examples, { doc, onOpen: openExample }) : null;
  if (examplesView) sidebar.register({ id: 'examples', title: 'Examples', icon: '★' });
  registerLearnCommands(commands, { docTabs, examples, openExample, sidebar, showPanel });

  if (store.showOnStartup()) docTabs.openWelcome(); else docTabs.closeWelcome();
  // A circuit change made from elsewhere (Code tab, undo) while Welcome is showing brings the document forward.
  let seenEpoch = app.documentEpoch;
  app.onChange(() => {
    if (app.documentEpoch !== seenEpoch) {
      seenEpoch = app.documentEpoch;
      if (docTabs.active === 'welcome') docTabs.showDocument();
      // The library adjusts the parent stack itself (open, child edit, back) within the same tick;
      // a whole-document replacement that left the stack untouched (import, share link, code apply) drops it.
      const depth = docTabs.depth;
      if (depth > 0) queueMicrotask(() => { if (docTabs.depth === depth) docTabs.documentOpened('replace', null); });
    }
    docTabs.render();
  });

  return {
    docTabs, welcome, examplesView, openExample,
    documentOpened: (kind, parent) => docTabs.documentOpened(kind, parent),
    note: () => (lesson && lesson.epoch === app.documentEpoch ? lesson.text : ''),
  };
}
