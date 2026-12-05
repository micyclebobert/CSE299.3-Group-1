Title: Welcome hides circuit controls, unsaved-changes unload warning, Library search

Summary:
Three UI changes.

1. Welcome page hides circuit controls. While the Welcome tab is active, the toolbar's Run (Run to end, rewind), Qubits and Columns, File and history (New, Save, Undo, Redo), Clear, zoom, its separators, the More overflow button and the floating debug bar are hidden. Panel toggles and the theme toggle stay. Implemented as an `is-welcome` class on `#editor-head` (CSS in `controls.css`), toggled by `learnSetup.js` via a new `onWelcomeChange` option that fires only on Welcome entry or exit. The toolbar overflow is now created before `learnSetup` (so a startup Welcome tab measures correctly) and re-measured when Welcome closes. Keyboard shortcuts for these commands still work while Welcome is shown.

2. Unsaved-changes warning on reload or quit. New `src/ui/shell/unloadGuard.js` adds a `beforeunload` listener that calls `preventDefault` when the library's existing `isDirty()` is true. Wired in `browserApp.js`. The browser shows its own generic prompt.

3. Library search. `LibraryView.js` gains a search box above the Circuits and Subcircuits lists. It filters both lists by name (case-insensitive substring, via the pure `src/ui/sidebar/libraryFilter.js`) and shows a "No saved circuit matches ..." / "No subcircuit matches ..." line when a list is empty after filtering.

Tests: new `test/ui/shell/unloadGuard.test.js` and `test/ui/sidebar/libraryFilter.test.js`; added cases to `LibraryView.test.js` and `learnSetup.test.js`. `npm run lint` clean; `npm test shortout`: 2348 pass, 0 fail, 9 skipped. Browser behaviour was not checked by hand in a real browser. FOLDER_STRUCTURE.md lists the new files.
