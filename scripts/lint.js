#!/usr/bin/env node
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const MAX_LINES = 400;

const ENGINE_DIRS = ['src/core', 'src/circuit', 'src/sim', 'src/measurement'];
const LEAF_DIRS = ['src/gates', 'src/debugger', 'src/inspector', 'src/ai'];
const MAIN_FILE = 'src/main.js';

const errors = [];
let fileCount = 0;

function addError(file, line, msg) {
  errors.push({ file, line, msg });
}

function isEngineFile(rel) {
  return ENGINE_DIRS.some((d) => rel.startsWith(d + '/') || rel === d);
}

function isLeafFile(rel) {
  return LEAF_DIRS.some((d) => rel.startsWith(d + '/') || rel === d);
}

function isMainFile(rel) {
  return rel === MAIN_FILE;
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

function readLines(file) {
  return fs.readFileSync(file, 'utf8').split('\n');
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

const srcDirs = ['src', 'test', 'scripts', 'cli'];
const allFiles = [];
for (const d of srcDirs) {
  if (fs.existsSync(path.join(ROOT, d))) {
    allFiles.push(...collectJsFiles(path.join(ROOT, d)));
  }
}

for (const file of allFiles) {
  fileCount += 1;
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');

  // 1. File size cap (400 lines)
  if (lines.length > MAX_LINES) {
    addError(file, 1, `File exceeds ${MAX_LINES} lines (${lines.length})`);
  }

  // 2. No `var` keyword (declaration form; ignores string/regex literal content)
  const varDeclRe = /(?:^|[^\w$])var\s+\w/;
  for (let i = 0; i < lines.length; i += 1) {
    if (varDeclRe.test(lines[i])) {
      addError(file, i + 1, '`var` is forbidden; use `const` or `let`');
    }
  }

  // 3. No default exports
  if (/export\s+default\b/.test(content)) {
    addError(file, 1, 'Default exports are forbidden; use named exports only');
  }

  // 4. No barrel files (index.js)
  if (path.basename(file) === 'index.js') {
    addError(file, 1, 'Barrel/index.js files are forbidden; import concrete modules directly');
  }

  // 5. Engine files must not reference DOM globals (window/document)
  if (isEngineFile(rel)) {
    const domRe = /\b(window|document)\b/;
    for (let i = 0; i < lines.length; i += 1) {
      if (domRe.test(lines[i])) {
        addError(file, i + 1, `DOM global referenced in engine module: ${lines[i].trim()}`);
      }
    }
  }

  // 6. Restricted imports: gates/ and leaves only importable by main.js
  //    Tests are exempt (they import source modules under test).
  const isTestFile = rel.startsWith('test/');
  if (!isTestFile) {
    const specifiers = findImportSpecifiers(content);
    for (const spec of specifiers) {
      const norm = spec.split(path.sep).join('/');
      const isRestricted = LEAF_DIRS.some((d) => norm.includes(d.split('/')[1] + '/'));
      const isLeafTarget = LEAF_DIRS.some((d) => norm.startsWith('./' + d.split('/')[1] + '/') || norm.startsWith('../' + d.split('/')[1] + '/') || norm === './' + d.split('/')[1] || norm === '../' + d.split('/')[1]);

      if ((isRestricted || isLeafTarget) && !isMainFile(rel)) {
        const owner = LEAF_DIRS.find((d) => norm.includes(d.split('/')[1]));
        addError(file, 1, `Import of ${spec} from non-main.js file ${rel}; ${owner.split('/')[1]}/ is imported exclusively by main.js`);
      }

      // Zero inter-feature edges: a leaf file must not import another leaf
      if (isLeafFile(rel)) {
        const otherLeaf = LEAF_DIRS.find((d) => norm.includes(d.split('/')[1] + '/') && d.split('/')[1] !== rel.split('/')[1]);
        if (otherLeaf) {
          addError(file, 1, `Inter-feature edge: ${rel} imports ${spec} from ${otherLeaf.split('/')[1]}/; zero imports between leaf folders`);
        }
      }
    }
  }
}

if (errors.length > 0) {
  process.stderr.write(`Lint failed: ${errors.length} problem(s) across ${fileCount} file(s)\n`);
  for (const e of errors) {
    const label = e.line ? `${e.file}:${e.line}` : e.file;
    process.stderr.write(`  ${label}: ${e.msg}\n`);
  }
  process.exit(1);
}

process.stdout.write(`Lint passed: ${fileCount} file(s), 0 problems\n`);
