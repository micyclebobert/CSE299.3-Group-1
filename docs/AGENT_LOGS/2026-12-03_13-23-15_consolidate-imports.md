Title: Consolidate duplicate imports and fix messy import path

Summary:
- src/main.js: Removed the double import of `./circuit/GateRegistry.js` (was imported in the top import block and again via a separate `export ... from` statement). Consolidated into a single import of all seven bindings plus one combined re-export.
- src/main.js: Merged the two separate `export ... from './editor/Interaction.js'` re-export statements into one combined re-export.
- src/ui/placementView.js: Fixed the messy import path `../../src/editor/Interaction.js` to the relative `../editor/Interaction.js`.

Layering rules verified intact: no `circ/`→`gates/` edge, no core→outside-core imports, no inter-leaf (debugger/inspector/ai) imports; gates/ and leaves remain imported exclusively by main.js. Lint passes all import/layering checks; `npm test` passes (1162 pass, 0 fail, 22 Shor's skipped). The only remaining lint findings are pre-existing file-size caps (browserApp.js 477 lines, IOAnalyzerUI.test.js 402 lines) unrelated to these changes.
