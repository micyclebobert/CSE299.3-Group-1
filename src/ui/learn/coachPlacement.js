// =============================================================================
// src/ui/learn/coachPlacement.js
// -----------------------------------------------------------------------------
// Pure: picks the top-left corner of the coach card so it covers neither its
// target nor any `avoid` rect (e.g. the bottom panel). Candidates are the four
// sides of the target (most free space first) and the viewport corners; the one
// with the least overlap wins, earlier candidates winning ties. Rects are
// { left, top, width, height } in client space.
// =============================================================================

const overlap = (a, b) => Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left))
  * Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));

export function coachPlacement({ target = null, card, viewport, avoid = [], margin = 8 }) {
  const clamp = (v, size, max) => Math.max(margin, Math.min(v, max - size - margin));
  const at = (left, top) => ({ left: clamp(left, card.width, viewport.width), top: clamp(top, card.height, viewport.height) });
  const corners = [
    at(viewport.width, viewport.height), at(0, viewport.height), at(viewport.width, 0), at(0, 0),
  ];
  const obstacles = (target ? [target] : []).concat(avoid).filter((r) => r && r.width > 0 && r.height > 0);
  let candidates = corners;
  if (target && target.width > 0 && target.height > 0) {
    const sides = [
      { space: viewport.width - (target.left + target.width), pos: at(target.left + target.width + margin, target.top) },
      { space: target.left, pos: at(target.left - card.width - margin, target.top) },
      { space: viewport.height - (target.top + target.height), pos: at(target.left, target.top + target.height + margin) },
      { space: target.top, pos: at(target.left, target.top - card.height - margin) },
    ].sort((a, b) => b.space - a.space);
    candidates = sides.map((s) => s.pos).concat(corners);
  }
  let best = candidates[0];
  let bestCost = Infinity;
  for (const pos of candidates) {
    const box = { left: pos.left, top: pos.top, width: card.width, height: card.height };
    const cost = obstacles.reduce((sum, r) => sum + overlap(box, r), 0);
    if (cost < bestCost) { best = pos; bestCost = cost; }
  }
  return best;
}
