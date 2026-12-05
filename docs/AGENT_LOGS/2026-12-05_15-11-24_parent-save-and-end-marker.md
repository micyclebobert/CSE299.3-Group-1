Title: Keep parent identity when editing a subcircuit; trim emptied tail columns

Summary:
- Opening a subcircuit from an unsaved main circuit and choosing Save now keeps the main circuit's saved name and clean state: the parent snapshot carries docName, label and savedJson, restore() re-attaches them, and the tab strip shows the saved name. Reopening the subcircuit no longer prompts again.
- New trimEmptiedTail(before, after) in circuit/_circuitEdits.js drops trailing columns that an edit emptied (delete, cut, move, group), so the end marker follows the last remaining gate. Columns that were already empty (added with + Column) are kept.
- Tests: trimEmptiedTail unit test and a new BrowserUICircuitLibraryParent.test.js (split from the library test file for the size cap).
