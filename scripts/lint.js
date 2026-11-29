#!/usr/bin/env node
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const MAX_LINES = 400;

const ENGINE_DIRS = ['src/core', 'src/circuit', 'src/sim', 'src/measurement'];
const LEAF_DIRS = ['src/gates', 'src/debugger', 'src/inspector', 'src/ai'];
const MAIN_FILE = 'src/main.js';

function isEngineDir(rel) {
  return ENGINE_DIRS.some((d) => rel.startsWith(d + '/') || rel === d);
}

function isLeafDir(rel) {
  return LEAF_DIRS.some((d) => rel.startsWith(d + '/') || rel === d);
}

function isMainFile(rel) {
  return rel === MAIN_FILE;
}

function isTestFile(rel) {
  return rel.startsWith('test/');
}

function collectJsFiles(dir) {
  const out = [];
  function walk(d) {
    const entries = fs.readdirSync(d, { withFileTypes: true });
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith('.js')) out.push(full);
    }
  }
  walk(dir);
  return out;
}

function findImportSpecifiers(content) {
  const specifiers = [];
  const importRe = /import\s+(?:[^;]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  let m;
  while ((m = importRe.exec(content)) !== null) {
    specifiers.push(m[1]);
  }
  return specifiers;
}

function getLeafOwner(spec) {
  const norm = spec.split(path.sep).join('/');
  return LEAF_DIRS.find((d) => norm.includes(d.split('/')[1] + '/'));
}

function resolveImport(importingFileRel, spec) {
  const norm = spec.split(path.sep).join('/');
  if (!norm.startsWith('./') && !norm.startsWith('../')) return norm;
  const importingDir = path.dirname(path.join(ROOT, importingFileRel));
  const resolved = path.resolve(importingDir, norm);
  let rel = path.relative(ROOT, resolved).split(path.sep).join('/');
  if (rel.startsWith('src/')) rel = rel.slice(4);
  return rel;
}

function runLint() {
  const errors = [];
  let fileCount = 0;
  const checkedFiles = new Set();

  function addError(file, line, msg) {
    errors.push({ file, line, msg });
  }

  const srcDirs = ['src', 'test', 'scripts', 'cli'];
  const allFiles = [];
  for (const d of srcDirs) {
    const full = path.join(ROOT, d);
    if (fs.existsSync(full)) allFiles.push(...collectJsFiles(full));
  }

  const srcFiles = new Set();
  for (const f of allFiles) {
    const rel = path.relative(ROOT, f).split(path.sep).join('/');
    if (rel.startsWith('src/')) srcFiles.add(rel);
  }

  // ---------------------------------------------------------------------------
  // Per-file checks
  // ---------------------------------------------------------------------------

  for (const file of allFiles) {
    fileCount += 1;
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    checkedFiles.add(rel);
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split('\n');

    // 1. File size cap (400 lines)
    if (lines.length > MAX_LINES) {
      addError(file, 1, `File exceeds ${MAX_LINES} lines (${lines.length})`);
    }

    // 2. No spaces in file path
    if (rel.includes(' ')) {
      addError(file, 1, `File path contains spaces: ${rel}`);
    }

    // 3. No `var` declarations
    const varDeclRe = /(?:^|[^\w$])var\s+\w/;
    for (let i = 0; i < lines.length; i += 1) {
      if (varDeclRe.test(lines[i])) {
        addError(file, i + 1, '`var` is forbidden; use `const` or `let`');
      }
    }

    // 4. No default exports
    if (/export\s+default\b/.test(content)) {
      addError(file, 1, 'Default exports are forbidden; use named exports only');
    }

    // 5. No barrel/index.js files
    if (path.basename(file) === 'index.js') {
      addError(file, 1, 'Barrel/index.js files are forbidden; import concrete modules directly');
    }

    // 6. No license headers (copyright/license block at top of file)
    const headerLines = lines.slice(0, 5).join('\n');
    if (/©|copyright|license|apache|mit\b/i.test(headerLines)) {
      addError(file, 1, 'License headers are forbidden; no boilerplate at top of file');
    }

    // 7. No Closure JSDoc type annotations (@type, @typedef, @template)
    const closureRe = /\*\s*@(type|typedef|template)\b/;
    for (let i = 0; i < lines.length; i += 1) {
      if (closureRe.test(lines[i])) {
        addError(file, i + 1, 'Closure JSDoc type annotations are forbidden');
      }
    }

    // 8. No module-level mutable state (let at column 0, outside functions/classes)
    //    Test files are exempt (they need mutable state for fixtures).
    if (!isTestFile(rel)) {
      for (let i = 0; i < lines.length; i += 1) {
        if (/^let\s/.test(lines[i])) {
          addError(file, i + 1, 'Module-level mutable state forbidden (`let` at top level); use `const`');
        }
      }
    }

    // 9. Engine files must not reference DOM globals (window/document)
    if (isEngineDir(rel)) {
      const domRe = /\b(window|document)\b/;
      for (let i = 0; i < lines.length; i += 1) {
        if (domRe.test(lines[i])) {
          addError(file, i + 1, `DOM global referenced in engine module: ${lines[i].trim()}`);
        }
      }
    }

    // 10. Explicit .js extensions in imports
    const specifiers = findImportSpecifiers(content);
    for (const spec of specifiers) {
      if (spec.startsWith('.') || spec.startsWith('/')) {
        if (!spec.endsWith('.js')) {
          addError(file, 1, `Import missing .js extension: ${spec}`);
        }
      }
    }

    // 12. Restricted imports: gates/ and leaves only importable by main.js
    //     Tests are exempt (they import source modules under test).
    if (!isTestFile(rel)) {
      for (const spec of specifiers) {
        const norm = spec.split(path.sep).join('/');
        const owner = getLeafOwner(norm);
        if (owner && !isMainFile(rel)) {
          addError(file, 1, `Import of ${spec} from non-main.js file ${rel}; ${owner.split('/')[1]}/ is imported exclusively by main.js`);
        }

        // Zero inter-feature edges: a leaf file must not import another leaf
        if (isLeafDir(rel)) {
          const otherLeaf = LEAF_DIRS.find((d) => norm.includes(d.split('/')[1] + '/') && d.split('/')[1] !== rel.split('/')[1]);
          if (otherLeaf) {
            addError(file, 1, `Inter-feature edge: ${rel} imports ${spec} from ${otherLeaf.split('/')[1]}/; zero imports between leaf folders`);
          }
        }
      }
    }

  // 13. Layering: core/ imports only core/
  if (rel.startsWith('src/core/')) {
    for (const spec of specifiers) {
      if (!spec.startsWith('.') && !spec.startsWith('/')) continue;
      const target = resolveImport(rel, spec);
      if (!target.startsWith('core/') && target !== 'core') {
        addError(file, 1, `Layer violation: core/ module ${rel} imports ${spec} (core/ may only import internal core/ files)`);
      }
    }
  }

  // 14. Layering: circuit/ imports core/ + circuit/ only
  if (rel.startsWith('src/circuit/')) {
    for (const spec of specifiers) {
      if (!spec.startsWith('.') && !spec.startsWith('/')) continue;
      const target = resolveImport(rel, spec);
      const isCore = target.startsWith('core/') || target === 'core';
      const isCircuit = target.startsWith('circuit/') || target === 'circuit';
      if (!isCore && !isCircuit) {
        addError(file, 1, `Layer violation: circuit/ module ${rel} imports ${spec} (circuit/ may only import core/ and circuit/)`);
      }
    }
  }

  // 15. Layering: sim/ & measurement/ import core/ + circuit/ + own layer
  const simLayerDirs = ['src/sim', 'src/measurement'];
  const isSimLayer = simLayerDirs.some((d) => rel.startsWith(d + '/') || rel === d);
  if (isSimLayer) {
    for (const spec of specifiers) {
      if (!spec.startsWith('.') && !spec.startsWith('/')) continue;
      const target = resolveImport(rel, spec);
      const isCore = target.startsWith('core/') || target === 'core';
      const isCircuit = target.startsWith('circuit/') || target === 'circuit';
      const isOwnSim = target.startsWith('sim/') || target === 'sim';
      const isOwnMeasurement = target.startsWith('measurement/') || target === 'measurement';
      if (!isCore && !isCircuit && !isOwnSim && !isOwnMeasurement) {
        addError(file, 1, `Layer violation: ${rel.split('/')[0]}/${rel.split('/')[1]}/ module ${rel} imports ${spec} (may only import core/, circuit/, and own layer)`);
      }
    }
  }

    // 16. measurement/ never imports gates/ and gates/ never imports measurement/
    if (rel.startsWith('src/measurement/')) {
      for (const spec of specifiers) {
        const norm = spec.split(path.sep).join('/');
        if (norm.includes('gates/')) {
          addError(file, 1, `Layer violation: measurement/ module ${rel} imports gates/ (measurement must never import gates)`);
        }
      }
    }
    if (rel.startsWith('src/gates/')) {
      for (const spec of specifiers) {
        const norm = spec.split(path.sep).join('/');
        if (norm.includes('measurement/')) {
          addError(file, 1, `Layer violation: gates/ module ${rel} imports measurement/ (gates must never import measurement)`);
        }
      }
    }

    // 17. Namespace import for kernel.js: files importing kernel.js must use `import * as Kernel`
    for (const spec of specifiers) {
      const norm = spec.split(path.sep).join('/');
      if (norm.endsWith('kernel.js') || norm.endsWith('../sim/kernel.js') || norm.endsWith('./kernel.js')) {
        const kernelImportRe = new RegExp(
          'import\\s+\\*\\s+as\\s+\\w+\\s+from\\s+[\'"]' + spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\'"]'
        );
        if (!kernelImportRe.test(content)) {
          addError(file, 1, `kernel.js must be imported via namespace import (import * as Kernel from '${spec}')`);
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Cross-file checks
  // ---------------------------------------------------------------------------

  // 18. 1:1 test mirroring: every src/*.js has a corresponding test/*.test.js
  for (const srcRel of srcFiles) {
    const testRel = srcRel.replace(/^src\//, 'test/').replace(/\.js$/, '.test.js');
    if (!checkedFiles.has(testRel) && !fs.existsSync(path.join(ROOT, testRel))) {
      addError(srcRel, 1, `Missing mirrored test: test/${path.basename(srcRel, '.js')}.test.js`);
    }
  }

  // ---------------------------------------------------------------------------
  // Deduplicate and report
  // ---------------------------------------------------------------------------

  const seen = new Set();
  const uniqueErrors = [];
  for (const e of errors) {
    const key = `${e.file}:${e.line}:${e.msg}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueErrors.push(e);
    }
  }

  if (uniqueErrors.length > 0) {
    process.stderr.write(`Lint failed: ${uniqueErrors.length} problem(s) across ${fileCount} file(s)\n`);
    for (const e of uniqueErrors) {
      const label = e.line ? `${e.file}:${e.line}` : e.file;
      process.stderr.write(`  ${label}: ${e.msg}\n`);
    }
    process.exit(1);
  }

  process.stdout.write(`Lint passed: ${fileCount} file(s), 0 problems\n`);
}

runLint();
