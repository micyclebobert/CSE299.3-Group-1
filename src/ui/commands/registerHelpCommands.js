// =============================================================================
// src/ui/commands/registerHelpCommands.js
// -----------------------------------------------------------------------------
// "Help: Keyboard Shortcuts" (also the "?" key outside text fields), which
// toggles the shortcut sheet generated from the registry.
// =============================================================================

export function registerHelpCommands(registry, { sheet }) {
  registry.register({ id: 'help.shortcuts', title: 'Help: Keyboard Shortcuts', category: 'Help', keybinding: '?', run: () => { sheet.toggle(); } });
  return registry;
}
