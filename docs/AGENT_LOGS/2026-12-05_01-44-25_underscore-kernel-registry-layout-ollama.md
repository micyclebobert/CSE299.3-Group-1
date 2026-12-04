Title: Prefix kernel, GateRegistry, Layout and ollama modules with `_`

Summary:
Renamed `kernel.js`, `GateRegistry.js`, `Layout.js` and `ai/ollama.js` (and their mirrored tests) to `_` names via the rename script, rewriting importers, headers and canonical docs. Removed the unused `ollama` facade. Dropped the primary-export allowlist from the scratch auditor. `npm run lint` and `npm test` pass (2196 pass, 0 fail, 9 skipped).
