// =============================================================================
// src/ui/learn/walkthroughSetup.js
// -----------------------------------------------------------------------------
// Wires walkthroughs: one Walkthrough engine per definition (progress persisted
// in storage), the coach-mark view, re-checking on every app render, and the
// Help commands. Returns { list, open } for the Welcome tab. Targets "canvas:x"
// resolve through canvasRegionRect; anything else is a CSS selector. Next stays
// disabled until the step's check passes; "Show me" runs the step's `show`
// action; steps flagged `final` move the playhead to the end when they start.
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
      return canvasRegionRect(target.slice(7), { rect: canvas.getBoundingClientRect(), scale: getScale(), columns: typeof app.gridExtent === 'function' ? app.gridExtent() : app.currentCircuit.columns.length, numQubits: app.numQubits });
    }
    const node = doc.querySelector(target);
    return node && typeof node.getBoundingClientRect === 'function' ? node.getBoundingClientRect() : null;
  };

  const ui = { showTab: (id) => { doc.querySelector(`#tabbtn-${id}`)?.click?.(); } };
  const recheck = () => {
    if (!active) return;
    active.notify(walkthroughContext(app, { tab: activeTab }));
    view.refresh();
  };
  // Entering a step that reads the end state moves the playhead there (the card says so).
  const enter = () => { if (active?.current?.final && typeof app.runToEnd === 'function') app.runToEnd(); recheck(); };
  const avoid = () => ['#panel-bottom'].map((sel) => doc.querySelector(sel)).filter((n) => n && typeof n.getBoundingClientRect === 'function').map((n) => n.getBoundingClientRect());

  const view = new WalkthroughView(doc, {
    resolveTarget, resolveAvoid: avoid,
    onBack: () => { if (active) { active.back(); enter(); } },
    onNext: () => { if (active && active.passed) { active.next(); enter(); } },
    onSkip: () => { if (active) { active.skipStep(); enter(); } },
    onShow: () => { const step = active?.current; if (step?.show) { step.show(app, ui); recheck(); } },
    onClose: () => { active?.skip(); active = null; view.close(); },
  });
  if (doc.body) view.mount();

  function open(id) {
    const engine = engines.get(id);
    if (!engine) return false;
    showDocument();
    engine.begin();
    active = engine;
    view.show(engine);
    enter();
    return true;
  }

  // Re-check after every render (the step only advances when the user clicks Next).
  app.onRender(recheck);

  const list = () => defs.map((d) => ({ id: d.id, title: d.title, description: d.description, progress: engines.get(d.id).progress() }));
  registerWalkthroughCommands(commands, { list, open, showWelcome });
  return { list, open, close: () => { active = null; view.close(); }, view };
}
