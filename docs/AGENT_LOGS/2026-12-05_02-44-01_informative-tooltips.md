Title: Informative tooltips across the UI

Summary:
Audited every interactive control in the browser UI and replaced terse or missing tooltips with text that says what the control does and any non-obvious behaviour (modifier keys, double-click, Enter to apply, units, ranges, what can be undone, what is stored where). Each behavioural claim was checked against the code.

- Gate palette: new pure `src/ui/sidebar/paletteTooltip.js` builds a multi-line tooltip from the injected `gateInfo` (full name, summary, effect on |0⟩/|1⟩, rows/controls used, default θ as a π fraction, how to place). Subcircuit entries list their inner gate sequence. A disabled user subcircuit no longer shows edit/delete hints. Category headers say they expand/collapse.
- `bindCommandButtons` keeps an element's authored HTML title and appends the shortcut once, instead of overwriting it with the bare command title.
- index.html: toolbar, bottom tabs, shots input, Code tab controls, save dialog, toast and canvas titles. Fixed the Save tooltip, which wrongly said "save as a subcircuit". Shell: resize sashes, activity bar, status bar items, document tabs. The share status message now points to the real Code tab section.
- Canvas: the gate hover card now shows effect lines, column/target/control placement, θ in π/rad/degrees, subcircuit extents and a verified interaction hint. New `regionHoverInfo.js` adds hover help for control dots, the ruler strip and numbers, row labels, and empty cells while a gate is armed.
- Panel/analysis: each analysis has a `description` used as its button tooltip; result-card actions carry `title`s; tooltips on the condition builder, state table (including per-row |α|), histogram, Bloch grid, AI connection bar, provider manager and Generate pane. New `titled()` helper in `_domHelpers.js`.
- Sidebar/details/learn/debug bar: breakpoints, library, examples, gate card (including per-cell matrix titles), controls and θ editors, Welcome, walkthrough coach mark, shortcut sheet, timeline scrubber and ticks.
- Tests: new `paletteTooltip.test.js` and `regionHoverInfo.test.js`, plus assertions in the existing tests. Fixed a false positive in `test/ui/style/theme.test.js`, where the colour-name regex matched `white-space`.
