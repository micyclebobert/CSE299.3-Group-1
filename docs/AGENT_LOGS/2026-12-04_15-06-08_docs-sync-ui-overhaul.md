Title: Sync docs with the shipped UI overhaul (D1)

Summary:
- FOLDER_STRUCTURE.md rewritten to the real tree: all src/ui subfolders (shell, commands, controller, canvas, details, analysis, panel, sidebar, learn, style), the pure editor/ and canvas/ folders, src/examples/ as a leaf, the cli/ folder, and the main.js -> index.html -> browserApp(browserDeps()) injection flow.
- README.md UI section corrected: sidebar views, bottom tabs, keys (debugger keys noted as present only with the debugger leaf), breakpoints, examples list (adds Superposition, Shor, sized Grover/QFT), analyses, walkthroughs, AI via local Ollama, browser support. Repository structure section replaced (it described a non-existent support/ layout).
- SOURCE_OF_TRUTH.md §3.2 (layout, leaf injection, editor/canvas/ui layers) and §7.1 (sidebar views, six bottom tabs, analysis tab) updated; stale canvas/theme.js and visualization/ references replaced in SOURCE_OF_TRUTH.md and CONVENTIONS.md.
- Stale references removed in docs/ai.md, docs/SUBCIRCUIT_PLAN.md (status of deleted BrowserUISubcircuits/BrowserUIGateControls), docs/NamingIssues.md (historical banner, deleted rows dropped, paths updated) and docs/STUDY_GUIDE.md (spot-fixed paths only).
- docs/Plans and docs/AGENT_LOGS were not changed.
- No code changes. npm test: 2149 pass, 0 fail, 9 skipped. npm run lint: passed.
