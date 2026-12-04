Title: Editing and save group (E1-E9): Save semantics, Library lists, storage keys, selection clamp, keyboard cursor, system clipboard

Summary:
- E1: Ctrl+S is File: Save Circuit (saves the document into the Library, asks for a name the first time via the in-app dialog), Ctrl+Shift+S is Save As, Save as Subcircuit is a separate command without a shortcut. The toolbar Save/New buttons are bound to their commands.
- E2: Library side bar is now a list (Circuits: open/rename/delete with qubits and date; Subcircuits: insert/edit/delete, import/export) built by sidebar/LibraryView.js over hidden palette-less library.* commands; layout buttons and the duplicate heading are gone; View: Reset Layout added.
- E3: ui/shell/storageKeys.js names every localStorage key (simqc. prefix + version) and migrates the old keys once (including the old single saved circuit into the circuits list).
- E4: _validateSelection clamps selection, highlights, hover, anchor, cursor and conflict cells after any circuit change.
- E5: keyboard cursor is kept by the controller, drawn on empty cells (cursorItems/cursorPainter), may move one column past the end (placing appends), and shows the armed gate ghost.
- E6: Group into Subcircuit uses the same in-app name dialog (sidebar/nameDialog.js).
- E7: commands for Save/Save As/Open/Import/Export, Measure Once, Sample (button bound), Replace Gate With..., AI Choose Model; circuit.rewind became an alias of debug.restart (registry aliases); doubled words and category-prefixed titles removed.
- E8: F5 is Debug: Continue / Run to Breakpoint everywhere (restarts at the end); the shortcut sheet gains a Browser group documenting Ctrl+R.
- E9: copy/cut mirror canonical JSON to the system clipboard (best effort); paste adopts foreign canonical JSON; paste lands at selection/cursor with a dashed footprint preview.
