Title: Rename provider-generic Ollama identifiers

Summary:
- src/ai/_ollama.js -> src/ai/_providerClient.js (and its test).
- callOllami -> callProvider, checkOllamaHealth -> checkProviderHealth, listOllamaModels -> listProviderModels, callOllamaWithRetry -> callProviderWithRetry, OLLAMA_TIMEOUT_MS -> PROVIDER_TIMEOUT_MS, error code OLLAMA_UNREACHABLE -> PROVIDER_UNREACHABLE.
- Generic doc comments and the AIExplainer console log now say "provider" not "Ollama"; AIBuilder retry error names "AI provider" for OpenAI-compatible providers.
- Kept Ollama-specific names: OLLAMA_PROVIDER, OLLAMA_BASE/CHAT_ENDPOINT/TAGS_ENDPOINT, the ollama kind, and Ollama-only error/hint texts.
- Updated FOLDER_STRUCTURE.md, SOURCE_OF_TRUTH.md, docs/STUDY_GUIDE.md. Lint and npm test pass.
