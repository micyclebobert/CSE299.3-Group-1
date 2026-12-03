Title: Subcircuits as first-class boxes (SUBCIRCUIT_PLAN phases 0-5, part of 6)

Summary:
Implemented docs/SUBCIRCUIT_PLAN.md.

Model: `Gate` gains `rowSpan` and `subcircuit` plus a `rows` getter; `GateColumn` checks disjointness over every spanned row; `Circuit` gains a frozen `subcircuits` name->Circuit table, `withColumns`, `withSubcircuits`, `withRows(n, columns?)`, and validates missing references, rowSpan mismatch, overflow and cycles.

Engine: `Flatten.js` rewritten. Boxes are inlined recursively with rows shifted to the box position and a `Outer/Inner` breadcrumb; each top-level column now shares one virtualColumn (B4), widened for boxes; empty columns consume none. `Serializer.js` reads/writes the optional `subcircuits` table and `{subcircuit, target, rowSpan}` boxes (version stays 1; only used definitions are exported; undefined refs, rowSpan mismatch and cycles rejected). URL codec and CLI unchanged and verified with a CLI test.

UI: `Renderer.js` emits `subcircuitBox`/`subcircuitPin`; `canvasRenderer.js` paints them. `Interaction.placeBox` places a box with conflict results instead of throwing (B1); hit-test, move, delete treat every covered row as occupied. Gate Properties shows name/rows and an "Edit subcircuit" button (index.html). Drag ghost/drop target use full box height. The debugger marker maps the step back to the editor column through `instruction.column`.

Library: saved circuits are kept as saved (no row/column dropping) and placed as named boxes. New pure helpers `referencesTo`, `rowCountChange`, `removeReferences`, `dependencyClosure`, `blockedWhileEditing`, `refreshFromLibrary`. Saving with a changed row count and deleting a used subcircuit confirm first and name the affected subcircuits; palette entries that would create a cycle are disabled while editing. Built-ins Bell/QFT2/Grover2 are read-only definitions built from `algorithms/` (B2); double-click opens an editable copy. Removed the duplicate `BrowserUISubcircuits.placeSubcircuit` (B5).

AI: explainer prompt and fallback mention the subcircuit breadcrumb.

Docs: SOURCE_OF_TRUTH §5.3/§6.1/§6.2 and CONVENTIONS §9/§11 updated.

Not done: debugger "step over box", collapse/expand view, and the "import as X (2)" offer when a loaded circuit's embedded definition differs from the library's (embedded copy is kept and the library is never overwritten).
