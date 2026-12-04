Title: Phase 5 step 2 - unified Insights panel and analyses

Summary:
Replaced the three stacked AI Explainer / AI Builder / I/O Analyzer sections of the Insights tab with one panel (`src/ui/panel/InsightsPanel.js`): scope chip (canvas selection, "Whole circuit" when empty), one button per applicable analysis, a Generate prompt box, an AI status chip with a model picker, and a newest-first list of `ResultCard`s (title, scope chip, Local/AI badge, status, summary, sections incl. collapsed ones, action buttons, copy, re-run, dismiss). Hovering a card sets `highlights` on the draw payload (`app.setHighlights`), drawn as a soft overlay by `highlightItems` in `src/canvas/selectionItems.js`.

Analyses (`src/ui/analysis/analyses/*`, deps injected through the registry `ctx`; each is also an `analyze.<id>` command and appears in the gate/row/column context menus as Explain, Influence from here, Find step where...):
- explain (local template per column, state read per column via getStateAtStep, fixes the "final state for every column" bug) and explainAI (per-column SparseSummary, prompt in a collapsed section, no "Context sent" dump, `strict` option on AIExplainer so failures are reported instead of silently templated).
- influence (IOAnalyzer + gate-by-gate propagation, plain-language edges, highlights).
- findStep (ConditionBuilder shared form, scans the trace, "Go to step" action).
- verify (Bell/GHZ/QFT/basis via injected `analytic`, match / closest / none).
- generate (AIBuilder preview with Apply/Discard; builder prompt now lists S, T, CZ, SWAP, Toffoli, Cu1).

AI status: new leaf `src/ai/OllamaStatus.js` (GET /api/tags), registered in `ai/registry.js` and exported from `main.js` (with `analytic`). `AIStatus` model + status-bar item "AI: online (model) / offline / not installed" running `ai.refreshStatus`; probe runs lazily on load and on click; the model is chosen from the installed models and persisted. Without the ai leaf, AI buttons are hidden and the status reads "AI: not installed".

Wiring lives in `src/ui/shell/insightsSetup.js`. Removed BrowserUIAI.js, BrowserUIO.js, aiExplainerView.js, ioAnalyzerView.js, the `ai.explain/ai.build/ai.analyze` commands, the old Insights DOM ids and their tests; added insights.css. Result gained `actions` and section `collapsed`; AnalysisRegistry.run returns null for cancelled analyses.
