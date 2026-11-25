Title: P0-13 feature-scoped cache invalidation and hit/miss exposure

Summary:
Added Cache.clearByPrefix(prefix) to src/ai/Cache.js, which removes all entries whose keys start with prefix while preserving cache instance identity. Added #cachePrefix = 'io:' private field to src/ai/IOAnalyzerUI.js, namespaced the analysis cache key as `${this.#cachePrefix}${Cache.sha256Hex(...)}` so keys literally start with the feature prefix, and changed clearCache() to use this.#cache.clearByPrefix(this.#cachePrefix) instead of this.#cache.clear() for feature-scoped invalidation. Updated two stale 64-char key format assertions in test/ai/IOAnalyzerUI.test.js to the namespaced io:<64hex> format. Verified with node --check on both sources and the full npm test suite: 1098 pass, 0 fail, 23 skipped.
