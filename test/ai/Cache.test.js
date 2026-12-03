// =============================================================================
// test/ai/Cache.test.js
// -----------------------------------------------------------------------------
// Unit tests for src/ai/Cache.js (pure JS SHA-256 + in-memory cache). No DOM,
// no network. Runs via node --test.
// =============================================================================

import assert from 'node:assert';
import { describe, it } from 'node:test';
import { Cache, sha256Hex, FileSystemStorage } from '../../src/ai/Cache.js';

describe('Cache SHA-256', () => {
  it('matches known SHA-256 of empty string', () => {
    const key = sha256Hex('');
    assert.equal(key, 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('matches known SHA-256 of "abc"', () => {
    const key = sha256Hex('abc');
    assert.equal(key, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('matches known SHA-256 of "hello world"', () => {
    const key = sha256Hex('hello world');
    assert.equal(key, 'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9');
  });

  it('cache key is deterministic and includes schema + prompt version', () => {
    const a = Cache.computeKey('json', '1', '1');
    const b = Cache.computeKey('json', '1', '1');
    assert.equal(a, b);
    assert.notEqual(Cache.computeKey('json', '1', '1'), Cache.computeKey('json', '1', '2'));
    assert.notEqual(Cache.computeKey('json', '1', '1'), Cache.computeKey('json', '2', '1'));
    assert.notEqual(Cache.computeKey('json-a'), Cache.computeKey('json-b'));
  });

  it('cache key is 64 lowercase hex chars', () => {
    const key = Cache.computeKey('anything');
    assert.equal(key.length, 64);
    assert.ok(/^[0-9a-f]{64}$/.test(key));
  });
});

describe('Cache store', () => {
  it('set/get/has round-trip', () => {
    const cache = new Cache();
    assert.equal(cache.has('k1'), false);
    assert.equal(cache.get('k1'), undefined);
    cache.set('k1', 'explanation one');
    assert.equal(cache.has('k1'), true);
    assert.equal(cache.get('k1'), 'explanation one');
  });

  it('overwrite updates value', () => {
    const cache = new Cache();
    cache.set('k1', 'first');
    cache.set('k1', 'second');
    assert.equal(cache.get('k1'), 'second');
  });

  it('independent instances do not share state', () => {
    const a = new Cache();
    const b = new Cache();
    a.set('k1', 'a-only');
    assert.equal(b.has('k1'), false);
  });
  it("clear preserves instance identity and removes all entries", () => {
    const cache = new Cache();
    cache.set("k1", "v1");
    cache.set("k2", "v2");
    assert.equal(cache.has("k1"), true);
    cache.clear();
    assert.equal(cache.has("k1"), false, "entries removed after clear");
    assert.equal(cache.has("k2"), false, "entries removed after clear");
    assert.equal(cache.get("k1"), undefined);
    assert.equal(cache.get("k2"), undefined);
    const cache2 = new Cache();
    cache2.clear();
    assert.equal(cache2.has("k1"), false, "clear on empty cache is safe");
  });

  it('clearByPrefix removes only keys with the prefix', () => {
    const cache = new Cache();
    cache.set('io:1', 'a');
    cache.set('io:2', 'b');
    cache.set('build:1', 'c');
    cache.set('io', 'bare');
    cache.clearByPrefix('io:');
    assert.equal(cache.has('io:1'), false);
    assert.equal(cache.has('io:2'), false);
    assert.equal(cache.get('build:1'), 'c');
    assert.equal(cache.get('io'), 'bare', 'a key shorter than the prefix is kept');
    cache.clearByPrefix('no-such-prefix');
    assert.equal(cache.get('build:1'), 'c');
    cache.clearByPrefix('');
    assert.equal(cache.has('build:1'), false, 'empty prefix matches every key');
    assert.equal(cache.has('io'), false);
  });
});

describe('Cache storage adapter', () => {
  it('falls back to in-memory only when no storage adapter is provided', () => {
    const cache = new Cache();
    cache.set('k1', 'v1');
    assert.equal(cache.get('k1'), 'v1');
    assert.equal(cache.has('k1'), true);
  });

  it('writes through to the storage adapter on set and reads back on get', () => {
    const store = new Map();
    const storage = {
      get: (key) => store.get(key),
      set: (key, value) => store.set(key, value),
      has: (key) => store.has(key),
      clear: () => store.clear(),
      clearByPrefix: (prefix) => {
        for (const k of store.keys()) {
          if (k.startsWith(prefix)) store.delete(k);
        }
      },
    };
    const cache = new Cache({ storage });
    cache.set('k1', 'v1');
    assert.equal(store.get('k1'), 'v1');
    assert.equal(cache.get('k1'), 'v1');
  });

  it('gets persisted entries from storage even when in-memory misses', () => {
    const store = new Map([['k1', 'persisted']]);
    const storage = {
      get: (key) => store.get(key),
      set: (key, value) => store.set(key, value),
      has: (key) => store.has(key),
      clear: () => store.clear(),
      clearByPrefix: () => {},
    };
    const cache = new Cache({ storage });
    assert.equal(cache.get('k1'), 'persisted');
    assert.equal(cache.has('k1'), true);
    assert.equal(cache.get('k1'), 'persisted');
  });

  it('clear propagates to storage', () => {
    const store = new Map([['k1', 'v1']]);
    const storage = {
      get: (key) => store.get(key),
      set: (key, value) => store.set(key, value),
      has: (key) => store.has(key),
      clear: () => store.clear(),
      clearByPrefix: () => {},
    };
    const cache = new Cache({ storage });
    cache.clear();
    assert.equal(store.has('k1'), false);
  });
});
