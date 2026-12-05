// =============================================================================
// src/ui/canvas/_boxOpen.js
// -----------------------------------------------------------------------------
// Double-clicking a subcircuit box on the canvas opens its definition for
// editing (the same action as the Details panel's "Edit subcircuit" button).
// Ignored while a palette entry is armed, so double-clicking never places twice.
// DOM-only; `cellOf(ev)` maps a pointer event to a { column, row } grid cell.
// =============================================================================

export function initBoxOpen(app, canvas, interaction, cellOf) {
  canvas.addEventListener('dblclick', (ev) => {
    const circuit = app.currentCircuit;
    if (!circuit || typeof app.editSubcircuit !== 'function') return;
    if (typeof app.getSelectedEntry === 'function' && app.getSelectedEntry()) return;
    const cell = cellOf(ev);
    const hit = interaction.getSelectedGate(circuit, cell.column, cell.row);
    if (!hit.conflict && hit.gate.subcircuit !== undefined) app.editSubcircuit(hit.gate.subcircuit);
  });
}
