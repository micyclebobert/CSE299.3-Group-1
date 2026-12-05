Title: AI Builder/Explainer prompt-engineering upgrade

Summary:
- New `src/ai/_prompts.js`: system messages (Builder, Explainer), sampling presets (low temperature, fixed seed), two few-shot Builder examples (Bell; Toffoli/SWAP/Cu1/Rz), `<request>` delimiting with delimiter stripping, repair-prompt builder, and a `{"error": ...}` escape hatch for impossible requests.
- `_provider.js` / `_providerClient.js`: `chatBody` and `callProvider` accept `system`, `temperature`, `seed`, `json` (Ollama `format: "json"`, OpenAI `response_format`). If a provider rejects JSON mode with HTTP 400/422, the call is retried once without it.
- `AIBuilder.js`: uses the system prompt and JSON mode; failed parse/validation re-prompts the model with the exact error (`options.repairs`, default 2); model-declared errors are surfaced without retry.
- `AIExplainer.js`: persona and rules moved to a system message; `PROMPT_VERSION` 3; cache keys include the system prompt text; new `AIExplainer.systemPrompt`; duplicate JSDoc removed. The Insights "Prompt sent" section now shows the system and user messages.
- Tests: updated for the system message and cache-key format; added `_prompts.test.js` and `AIBuilderRepair.test.js`. `npm test`: 0 failures.
