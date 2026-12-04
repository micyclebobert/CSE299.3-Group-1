// =============================================================================
// src/ui/learn/walkthroughSetup.js
// -----------------------------------------------------------------------------
// Wires walkthroughs: one Walkthrough engine per definition (progress persisted
// in storage), the coach-mark view, re-checking on every app render, and the
// Help commands. Returns { list, open } for the Welcome tab. Targets "canvas:x"
// resolve through canvasRegionRect; anything else is a CSS selector.
// =============================================================================

import { Walkthrough } from './Walkthrough.js';
import { WalkthroughView } from './WalkthroughView.js';
import { walkthroughContext } from './walkthroughContext.js';
import { canvasRegionRect } from './canvasRegionRect.js';
import { registerWalkthroughCommands } from '../commands/registerWalkthroughCommands.js';

export function walkthroughSetup(app, { commands, defs, doc = document, storage = null, canvas = null, showWelcome = () => {}, showDocument = () => {}, getScale = () => 1, activeTab = () => '' }) {
  const engines = new Map(defs.map((def) => [def.id, new Walkthrough(def, { storage })]));
  let active = null;

  const resolveTarget = (target) => {
    if (target.startsWith('canvas:')) {
      if (!canvas || !app.currentCircuit) return null;
      return canvasRegionRect(target.slice(7), { rect: canvas.getBoundingClientRect(), scale: getScale(), columns: app.currentCircuit.columns.length, numQubits: app.numQubits });
    }
    const node = doc.querySelector(target);
    return node && typeof node.getBoundingClientRect === 'function' ? node.getBoundingClientRect() : null;
  };

  const view = new WalkthroughView(doc, {
    resolveTarget,
    onBack: () => { if (active) { active.back(); view.refresh(); } },
    onNext: () => { if (active) { active.next(); view.refresh(); } },
    onSkip: () => { active?.skip(); active = null; view.close(); },
  });
  if (doc.body) view.mount();

  function open(id) {
    const engine = engines.get(id);
    if (!engine) return false;
    showDocument();
    engine.begin();
    active = engine;
    view.show(engine);
    return true;
  }

  // Re-check after every render; advancing may satisfy the next step at once (one step per render).
  app.onRender(() => {
    if (!active) return;
    active.notify(walkthroughContext(app, { tab: activeTab }));
    view.refresh();
  });

  const list = () => defs.map((d) => ({ id: d.id, title: d.title, description: d.description, progress: engines.get(d.id).progress() }));
  registerWalkthroughCommands(commands, { list, open, showWelcome });
  return { list, open, close: () => { active = null; view.close(); }, view };
}
