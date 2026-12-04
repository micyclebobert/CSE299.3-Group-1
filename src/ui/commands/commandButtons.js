// =============================================================================
// src/ui/commands/commandButtons.js
// -----------------------------------------------------------------------------
// Connects toolbar buttons to the registry: commands flagged `bind` get their
// click handler here; every command with a `buttonId` gets a tooltip that shows
// its title and shortcut. Idempotent per call; DOM access via the injected doc.
// =============================================================================

export function commandButtonTitle(registry, command) {
  const shortcut = registry.shortcut(command.id);
  return shortcut ? `${command.title} (${shortcut})` : command.title;
}

export function bindCommandButtons(registry, doc, getContext = () => ({})) {
  let bound = 0;
  for (const command of registry.list()) {
    if (!command.buttonId) continue;
    const el = doc.getElementById(command.buttonId);
    if (!el) continue;
    const shortcut = registry.shortcut(command.id);
    if (shortcut || !el.title) el.title = commandButtonTitle(registry, command);
    if (shortcut && typeof el.setAttribute === 'function') el.setAttribute('aria-keyshortcuts', shortcut.replace(/Ctrl/, 'Control'));
    if (command.bind) {
      el.addEventListener('click', () => { registry.run(command.id, getContext()); });
      bound += 1;
    }
  }
  return bound;
}

// Any element carrying data-command="<id>" runs that command on click (title bar search, placeholders).
export function bindCommandAttributes(registry, doc, getContext = () => ({})) {
  let bound = 0;
  for (const el of doc.querySelectorAll('[data-command]')) {
    const id = el.dataset.command;
    if (!registry.has(id)) continue;
    el.addEventListener('click', () => { registry.run(id, getContext()); });
    bound += 1;
  }
  return bound;
}

export const commandButtons = Object.freeze({
  commandButtonTitle,
  bindCommandButtons,
  bindCommandAttributes,
});
