Title: Add primary-export aliases matching base filenames

Summary:
Added primary-export aliases matching base filenames to seven source modules:
- src/algorithms/dj.js: export { deutschJozsa as dj };
- src/core/SparseSummary.js: export { marginals as SparseSummary };
- src/ui/browser-ui-tabs.js: export { initTabStrips as browserUiTabs };
- src/ui/browser-ui-canvas.js: export { initCanvasInteraction as browserUiCanvas };
- src/ui/browser-ui-io.js: export { initIOAnalyzer as browserUiIo };
- src/ui/browser-ui-ai.js: export { initAIViews as browserUiAi };
- src/ui/browser-ui-storage.js: export { initStorageAndHash as browserUiStorage };

Verification: node --check passed on all seven files; node scripts/run-tests.js on test/algorithms/dj.test.js and test/core/SparseSummary.test.js passed (17/17 tests, 0 failures).
