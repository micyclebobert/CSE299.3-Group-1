Title: Phase 6 review fixes

Summary:
Browser review of the learning layer found and fixed:
- glossary.js markTerm assigned node.dataset, which throws in strict mode on real DOM nodes (read-only property); the Details and State views crashed on first render. Now only assigned when missing (fake DOMs).
- Document tab kept the label "Untitled" after Save as subcircuit. BrowserUICircuitLibrary gains an onRelabel callback, wired in browserApp.js to re-render the document tabs.
- Loading JSON from the Code tab (or undo/new) while the Welcome tab was showing left Welcome covering the canvas; learnSetup.js now brings the document forward when the document epoch changes.
- Example descriptions and notes used ASCII "|0>" kets; now "|0⟩" like the rest of the UI.
- Shortcut sheet: "ContextMenu" key label shows as "Menu"; redundant "Category: " title prefixes are dropped inside their group.
Tests added for each. Leaf-deletion checks for ai/ and debugger/ passed (no exceptions, AI status "not installed", debug bar hidden); src/main.js restored byte-identically.
