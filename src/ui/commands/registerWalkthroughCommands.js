// =============================================================================
// src/ui/commands/registerWalkthroughCommands.js
// -----------------------------------------------------------------------------
// Help commands for the walkthroughs: "Help: Start Walkthrough..." (opens the
// Welcome tab where they are listed) and one "Help: Start Walkthrough: X" per
// walkthrough, so each is reachable from the command palette.
// =============================================================================

export function registerWalkthroughCommands(registry, { list, open, showWelcome }) {
  const add = (id, title, run) => registry.register({ id, title, category: 'Help', run });
  add('help.walkthrough', 'Help: Start Walkthrough…', () => { showWelcome(); });
  for (const item of list()) add(`help.walkthrough.${item.id}`, `Help: Start Walkthrough: ${item.title}`, () => { open(item.id); });
  return registry;
}
