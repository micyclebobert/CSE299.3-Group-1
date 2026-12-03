Title: Fix lint errors — split oversized browserApp.js and IOAnalyzerUI.test.js

Summary:
- Lint reported 2 errors: src/ui/browserApp.js (476 lines > 400 cap) and test/ai/IOAnalyzerUI.test.js (401 lines > 400 cap).
- Split browserApp.js: extracted all layout/resize engine logic (viewport, breakpoint media query, applyLayout, positionResizeHandles, resize handle setup, window/narrowMQ listeners) into new src/ui/layout.js exporting initLayout(). browserApp.js now imports initLayout and calls layout.applyLayout(). Reduced from 476 to 392 lines.
- Split IOAnalyzerUI.test.js: moved all state-boundary tests (setStateBoundary, getBoundaryInfo, setSelectedStep, boundary cache keys, boundary overrides) into new test/ai/IOAnalyzerUIBoundary.test.js. Original reduced from 401 to 276 lines.
- Added mirrored test test/ui/layout.test.js for new layout.js module.
- Verified: lint passes (0 problems across 198 files), npm test passes (1164 pass, 0 fail, 22 Shor's skipped).
