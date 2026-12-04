// =============================================================================
// src/ui/learn/helpSetup.js
// -----------------------------------------------------------------------------
// Wires the Help features in one call: glossary hover tooltips, the keyboard
// shortcut sheet and the guided walkthroughs (with their commands). Returns the
// walkthrough API { list, open, close } for the Welcome tab.
// =============================================================================

import { GlossaryTip } from './GlossaryTip.js';
import { ShortcutSheet } from './ShortcutSheet.js';
import { shortcutGroups } from './shortcutGroups.js';
import { walkthroughDefs } from './walkthroughDefs.js';
import { walkthroughSetup } from './walkthroughSetup.js';
import { registerHelpCommands } from '../commands/registerHelpCommands.js';

export function helpSetup(app, { commands, doc = document, storage = null, canvas = null, getScale = () => 1, showWelcome, showDocument }) {
  new GlossaryTip(doc).attach();
  registerHelpCommands(commands, { sheet: new ShortcutSheet(doc, () => shortcutGroups(commands)) });
  return walkthroughSetup(app, {
    commands, defs: walkthroughDefs, doc, storage, canvas, getScale, showWelcome, showDocument,
    activeTab: () => {
      const tab = doc.querySelector('#tab-strip .tab.active');
      return tab && tab.dataset ? tab.dataset.tab : '';
    },
  });
}
