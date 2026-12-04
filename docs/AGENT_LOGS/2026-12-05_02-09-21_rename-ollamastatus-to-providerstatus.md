Title: Rename OllamaStatus to ProviderStatus

Summary:
- Renamed src/ai/OllamaStatus.js -> src/ai/ProviderStatus.js (class ProviderStatus) and its test, since it now probes Ollama or any OpenAI-compatible provider.
- Updated the ai/ registry entry, _main.js, browserApp.js and the docs (FOLDER_STRUCTURE.md, SOURCE_OF_TRUTH.md, docs/STUDY_GUIDE.md).
- Renamed the injected `ollama` parameter to `providerStatus` in insightsSetup.js and AIStatus.js, and updated their tests.
- Historical agent logs were left unchanged.
