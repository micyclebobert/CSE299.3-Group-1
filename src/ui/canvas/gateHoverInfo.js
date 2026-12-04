// =============================================================================
// src/ui/canvas/gateHoverInfo.js
// -----------------------------------------------------------------------------
// Pure lookup for the canvas hover card: full gate name, one-line description and
// the angle when the gate has one. Gate metadata is the table injected from gates/
// through _main.js; without it only the bare gate name is shown. No DOM.
// =============================================================================

// Fallback used only when no metadata table is injected (title is the gate name).
export function gateHoverInfo(gate, info = null) {
  if (!gate) return null;
  if (gate.subcircuit !== undefined) {
    const rows = Number.isInteger(gate.rowSpan) ? ` across ${gate.rowSpan} rows` : '';
    return { title: `Subcircuit ${gate.subcircuit}`, description: `A saved circuit placed as one box${rows}.`, theta: null };
  }
  const entry = info && Object.prototype.hasOwnProperty.call(info, gate.name) ? info[gate.name] : null;
  const theta = Number.isFinite(gate.thetaRad) ? gate.thetaRad : null;
  return {
    title: entry ? entry.fullName : String(gate.name),
    description: entry ? entry.summary : 'Custom gate.',
    theta,
  };
}

export function formatTheta(thetaRad) {
  return `θ = ${thetaRad.toFixed(3)} rad (${((thetaRad * 180) / Math.PI).toFixed(1)}°)`;
}
