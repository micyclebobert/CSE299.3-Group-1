Title: Insights tab provider support and Generate pane

Summary:
- ai/ leaf: new `src/ai/_provider.js` maps provider config `{kind:'ollama'|'openai', baseUrl, apiKey?}` to endpoints (Ollama `/api/tags`, `/api/chat`; OpenAI-compatible `/models`, `/chat/completions` with Bearer auth and SSE streaming). `_ollama.js`, `OllamaStatus.js`, `AIExplainer.js`, `AIBuilder.js`, `AIBuilderUI.js` and `IOAnalyzer.js` accept `options.provider`. The qwen2.5:0.5b fallback is only tried for Ollama.
- ui/panel/ Insights UI: `AIStatus.js` manages providers (built-in "Ollama (local)" plus user-added OpenAI-compatible endpoints persisted in localStorage keys `simqc.ai.providers.v1`, `simqc.ai.provider.v1`, `simqc.ai.models.v1`); `ready` means online with at least one model.
- New panel files: `AIConnectionBar.js` (provider select, model select, status chip, "Providers…"; disabled "Nothing found" when no models), `ProviderManager.js` (add/remove OpenAI-compatible endpoints, cost/usage disclaimer), `GeneratePane.js` (separate "Generate circuit" pane), `_providerStore.js`, `_domHelpers.js`.
- `InsightsPanel.js` composes the connection bar with two panes: "Analyze" and "Generate circuit".
- `insightsSetup.js` adds `ctx.getProvider()` and the `ai.manageProviders` command.
- Tests added: `test/ai/_provider.test.js`, `test/ai/AIExplainerProvider.test.js`, `test/ui/panel/AIConnectionBar.test.js`, `test/ui/panel/ProviderManager.test.js`, `test/ui/panel/GeneratePane.test.js`, `test/ui/panel/_providerStore.test.js`, `test/ui/panel/_domHelpers.test.js`.
- Verification: `npm test` 2244 pass, 0 fail; `npm run lint` passing.
- Docs updated: `FOLDER_STRUCTURE.md` (ui/panel and ai bullets), `SOURCE_OF_TRUTH.md` (sections 3.2, 7.1 items 3/4/6, 8.1 provider selection).
