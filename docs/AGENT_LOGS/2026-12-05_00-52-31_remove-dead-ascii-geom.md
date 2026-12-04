Title: Remove dead modules Ascii.js and geom.js

Summary:
Deleted `src/circuit/Ascii.js` and `src/canvas/geom.js` plus their mirrored tests (`test/circuit/Ascii.test.js`, `test/canvas/geom.test.js`). Neither was imported by any production code (static or dynamic). Removed references from `SOURCE_OF_TRUTH.md`, `FOLDER_STRUCTURE.md`, and `docs/NamingIssues.md`. `npm test`: 2201 pass, 0 fail, 9 skipped.
