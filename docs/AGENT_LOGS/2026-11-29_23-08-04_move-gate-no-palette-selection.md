Title: Fix dragging an existing gate without a palette selection

Summary:
`src/ui/placementView.js` only attempted `app.moveGate(...)` when a palette entry
was selected (`if (entry) { if (pickOrigin) ... }`). With no palette selection
(e.g. a circuit loaded from JSON/URL), `entry` was null, so releasing a drag on
an existing gate silently did nothing.

The pointerup handler now branches on `pickOrigin` first: a picked gate is moved
regardless of palette selection, and `placeGateFromCell` is only used for a
palette placement. Added a mirrored regression test in
`test/ui/placementView.test.js` that drags an existing H from (0,0) to (0,1)
with `getSelectedEntry()` returning null and asserts `moveGate` receives the
snapped target row.

Verified in headless Chromium via the CDP harness: loading a one-gate circuit
from JSON with no palette selection, then dragging H from row 0 to row 1,
rewrites the canonical JSON to `"target": 1`.