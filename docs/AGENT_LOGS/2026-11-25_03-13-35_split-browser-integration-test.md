Title: Split browser-integration-comprehensive.test.js into two focused test files

Summary:
Split test/ui/browser-integration-comprehensive.test.js (401 lines, over the 400-line cap) into two focused test mirrors under 400 lines each:

1. test/ui/browser-integration.test.js (337 lines) — core integration tests: startup, palette placement, canvas repaint, inspector tabs, debugger transport/timeline/breakpoints, code import/export/share/copy, URL routing/hash, panel toggles, shots, public API.
2. test/ui/browser-ai-io.test.js (187 lines) — AI workflows and I/O analysis: AI explainer handler, AI builder build flow, cache hit/miss, IO analyzer analyze button/row selection/analysis result.

Both files include their own makeElement(), buildApp(), globalThis.window/document shims, and MockInspector/MockAIBuilderUI/MockIOAnalyzerUI classes, plus import '../../src/main.js' to seed the GateRegistry. Deleted test/ui/browser-integration-comprehensive.test.js. Verified with npm test: 1137 tests pass, 0 failures, 23 Shor's tests skipped.
