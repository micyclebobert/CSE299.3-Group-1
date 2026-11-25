Title: Fix P0-8: make src/main.js deletion-safe for ai/ leaf

Summary:
Updated src/main.js lines 117-126 to guard against missing ai/registry.js
when the ai/ folder is deleted. Changed `const { registry } = aiMod` to
`const registry = aiMod?.registry`, and wrapped each `registry.get(...)` call
in a ternary (`registry ? await registry.get(...) : undefined`) so that
missing leaves yield `undefined` instead of throwing
"Cannot read properties of undefined (reading 'get')".

Verified:
- `const cache = Cache ? new Cache() : null;` at line 128 already handles
  Cache being undefined (no change needed there).
- debugger/inspector imports (`const { Debugger } = dbgMod`, etc.) already
  degrade gracefully since destructuring undefined properties yields undefined.
- `node --check src/main.js` → SYNTAX OK
- `node scripts/run-tests.js "test/main.test.js"` → 3 pass, 0 fail.
