Title: P0-7 AI Explainer grounding at state step vc+1 and model-aware cache key

Summary:
- src/ui/aiExplainerView.js: In summarizeAtBoundary(), grounded virtual column vc at state step vc + 1 (state after column vc is applied) instead of vc. Final boundary uses targetStep directly, so the final state (step = scheduleLength) is included.
- src/ai/AIExplainer.js: In explain(), cache key now includes options.model (defaulting to DEFAULT_MODEL = 'qwen2.5:3b') so changing models does not reuse stale cached responses.
- test/ai/AIExplainer.test.js: Updated two cache tests to compute keys with the default model suffix '|qwen2.5:3b' matching the new key format.
- Verification: node scripts/run-tests.js "test/ai/AIExplainer.test.js" "test/ui/aiExplainerView.test.js" -> 17/17 pass, 0 fail.
