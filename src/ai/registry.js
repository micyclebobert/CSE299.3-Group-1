// =============================================================================
// src/ai/registry.js
// -----------------------------------------------------------------------------
// Compliant primary-export facade over the ai/ discardable leaf modules.
//
// Primary export: `registry` (matches base filename registry.js -> registry).
// Provides lazy get(name), list(), and has(name) accessors over AI leaf
// modules. Loads leaves via dynamic import so deleting any ai/ module does not
// crash _main.js. Does NOT re-export concrete modules (preserves leaf
// deletability; zero inter-leaf edges). DOM-free; runs in bare Node.js.
// =============================================================================

const AI_MODULES = [
  'AIExplainer',
  'IOAnalyzer',
  'AIBuilder',
  'SparseSummary',
  'AIBuilderUI',
  'IOAnalyzerUI',
  'Cache',
  'ProviderStatus',
];

// A deleted leaf rejects with ERR_MODULE_NOT_FOUND in Node and a code-less TypeError
// (failed fetch) in browsers; both mean "feature absent", not "app broken".
function isMissingModule(err) {
  return Boolean(err) && (err.code === 'ERR_MODULE_NOT_FOUND' || (err instanceof TypeError && !err.code));
}

const importLeaf = (name) => import(`./${name}.js`);

export const registry = {
  // `importer` is injectable so the failure paths can be tested without deleting files.
  async get(name, importer = importLeaf) {
    if (!AI_MODULES.includes(name)) {
      return undefined;
    }
    try {
      const mod = await importer(name);
      return mod[name];
    } catch (err) {
      // Never throw: _main.js awaits these at top level, so a rejection would stop the whole app.
      if (!isMissingModule(err)) {
        console.warn(`ai/${name}.js failed to load: ${err && err.message}`);
      }
      return undefined;
    }
  },

  list() {
    return [...AI_MODULES];
  },

  has(name) {
    return AI_MODULES.includes(name);
  },
};
