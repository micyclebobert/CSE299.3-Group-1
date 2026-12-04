Title: Address P0-C extractJson robustness and P1-5 num_ctx forwarding in AIExplainer

Summary:
P0-C (src/ai/AIBuilder.js): Rewrote extractJson() to iterate over every '{' candidate position, brace-match each to a balanced close, and return the first successfully JSON.parsed object instead of blindly starting at indexOf('{') and matching to the first depth===0. This prevents wrong/invalid slices when model output contains a '{' inside prose before the real JSON object.

P1-5 (src/ai/AIExplainer.js): Forwarded num_ctx: options.num_ctx into the callOllami() call inside AIExplainer.explain()'s model-fallback loop (line 344), matching the pattern AIBuilder.build() already uses. callOllami already reads options.num_ctx and includes it in the request body; explain() was the only caller not passing it through.

All 133 tests under test/ai/ pass; npm run lint reports 213 files, 0 problems. Remaining test failures (Qiskit cross-validation path error and pre-existing aiExplainerView Rx assertion) are environment-related and confirmed present on the base commit, unrelated to this change.
