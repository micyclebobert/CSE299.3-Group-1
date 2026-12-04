Title: Sync STUDY_GUIDE.md with the current UI and file layout

Summary:
- M8 (IDE shell) rewritten to describe the current VS Code-style layout: activity bar and side bar views, editor tabs with Welcome tab, qubit-row canvas with ruler/breakpoint strip, row-end readouts, floating debug bar, Details panel, six bottom tabs (State, Bloch Spheres, Shots, Output, Code, Insights), status bar, command palette and shortcut sheet. Added a per-folder map of src/ui/ (shell, commands, controller, canvas, details, panel, sidebar, analysis, learn, style). Removed the old "Right code/AI panel, Bottom inspector" description.
- M8 table row, section 4 (main.js wiring: loadLeaf, createShell/browserDeps) and the section 5 diagram updated; examples/ leaf added to the module tree.
- M9 (debugger) and M10 (inspector) "What it is" now say where the visible controls live (ui/canvas/DebugBar.js, ui/sidebar/BreakpointsView.js, bottom-panel tabs) and what the leaves supply. M10 file list adds StepReadouts.js.
- M11 (ai) file list adds AIBuilderUI.js, IOAnalyzerUI.js, OllamaStatus.js, ollama.js; mentions the Explain with AI analysis and the localhost Ollama dependency.
- Stale file paths fixed: SparseSummary.js moved out of core/ into ai/ (core section, module table, study path, dependency diagram, test list, and the connection table now say ai/ and that inspector/ computes its own purity terms); SubCircuit.js and Gate.js references replaced with GateColumn.js (which holds Gate) plus circuitEdits.js and circuitGroup.js; step-trace-apply.js and step-trace-compare.js renamed to stepTraceApply.js and stepTraceCompare.js throughout.
- "ESLint + CI" replaced with scripts/lint.js (npm run lint).
- Physics, engine and math sections are unchanged apart from the file-path corrections above.
