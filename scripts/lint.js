#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

export const MAX_LINES = 400;

const ENGINE_DIRS = ['src/core', 'src/circuit', 'src/sim', 'src/measurement'];
const LEAF_DIRS = ['src/gates', 'src/debugger', 'src/inspector', 'src/ai'];
const MAIN_FILE = 'src/_main.js';
// Presentation layers are fed by _main.js injection; they never import algorithms, examples or _main.js.
const UI_DIRS = ['src/ui', 'src/canvas', 'src/editor', 'src/state'];
// Leaf dirs (debugger, inspector, ai, gates) are already covered by the leaf-import rule.
const UI_FORBIDDEN = ['src/algorithms', 'src/examples'];
const SCAN_DIRS = ['src', 'test', 'scripts', 'cli'];
const DOM_GLOBALS = ['window', 'document', 'localStorage', 'sessionStorage', 'location', 'navigator'];

const inDir = (rel, d) => rel === d || rel.startsWith(d + '/');
const isEngineDir = (rel) => ENGINE_DIRS.some((d) => inDir(rel, d));
const leafOf = (rel) => LEAF_DIRS.find((d) => inDir(rel, d));
const isUiDir = (rel) => UI_DIRS.some((d) => inDir(rel, d));
const isTestFile = (rel) => rel.startsWith('test/');
const toRel = (root, file) => path.relative(root, file).split(path.sep).join('/');

export function collectJsFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith('.js')) out.push(full);
    }
  };
  walk(dir);
  return out;
}

// A trailing newline terminates the last line; it does not start a new one.
export function countLines(content) {
  if (content === '') return 0;
  const n = content.split('\n').length;
  return content.endsWith('\n') ? n - 1 : n;
}

const REGEX_PREV = '(,=:;!&|?{}[+-*%<>~^';
const REGEX_WORDS = ['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'yield', 'await'];

// Does a '/' following the code emitted so far start a regex literal (rather than divide)?
function startsRegex(out) {
  let j = out.length - 1;
  while (j >= 0 && /\s/.test(out[j])) j -= 1;
  if (j < 0) return true;
  // `i++ / 2` and `i-- / 2` divide: a doubled + or - ends an operand.
  if ((out[j] === '+' || out[j] === '-') && out[j - 1] === out[j]) return false;
  if (REGEX_PREV.includes(out[j])) return true;
  const m = /[\w$]+$/.exec(out.slice(Math.max(0, j - 12), j + 1));
  return m !== null && REGEX_WORDS.includes(m[0]);
}

// Blank out comments (and optionally string/regex contents) while keeping newlines,
// so regex checks neither match prose nor shift line numbers.
export function stripCode(src, keepStrings) {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '/' && d === '/') {
      while (i < src.length && src[i] !== '\n') i += 1;
    } else if (c === '/' && d === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') out += '\n';
        i += 1;
      }
      i += 2;
    } else if (c === '/' && startsRegex(out)) {
      out += c;
      i += 1;
      let inClass = false;
      while (i < src.length && src[i] !== '\n' && (inClass || src[i] !== '/')) {
        if (src[i] === '\\') {
          if (keepStrings) out += src[i];
          i += 1;
        } else if (src[i] === '[') inClass = true;
        else if (src[i] === ']') inClass = false;
        if (keepStrings && i < src.length && src[i] !== '\n') out += src[i];
        i += 1;
      }
      if (src[i] === '/') {
        out += '/';
        i += 1;
      }
    } else if (c === '"' || c === "'" || c === '`') {
      out += c;
      i += 1;
      while (i < src.length && src[i] !== c) {
        if (src[i] === '\\') {
          out += keepStrings ? src[i] : '';
          i += 1;
        }
        if (src[i] === '\n') out += '\n';
        else if (keepStrings) out += src[i];
        i += 1;
      }
      out += c;
      i += 1;
    } else {
      out += c;
      i += 1;
    }
  }
  return out;
}

export function findImportSpecifiers(content) {
  const code = stripCode(content, true);
  const res = [
    /\bimport\s+(?:[^;'"]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bexport\s+(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  const specifiers = [];
  for (const re of res) {
    let m;
    while ((m = re.exec(code)) !== null) specifiers.push(m[1]);
  }
  return specifiers;
}

// Resolve a relative specifier to a root-relative path ('src/x/y.js'); null if bare.
export function resolveSpec(rel, spec) {
  if (!spec.startsWith('./') && !spec.startsWith('../')) return null;
  return path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec));
}

const srcRelative = (target) => (target.startsWith('src/') ? target.slice(4) : target);

export function lintFile(rel, content) {
  const errors = [];
  const add = (rule, line, msg) => errors.push({ file: rel, line, rule, msg });
  const lines = content.split('\n');
  const code = stripCode(content, false).split('\n');
  const specs = findImportSpecifiers(content);

  const total = countLines(content);
  if (total > MAX_LINES) add('max-lines', 1, `File exceeds ${MAX_LINES} lines (${total})`);
  if (rel.includes(' ')) add('no-spaces', 1, `File path contains spaces: ${rel}`);

  for (let i = 0; i < code.length; i += 1) {
    if (/(?:^|[^\w$])var\s+[\w$]/.test(code[i])) add('no-var', i + 1, '`var` is forbidden; use `const` or `let`');
    if (/^(?:export\s+)?let\s/.test(code[i]) && !isTestFile(rel)) {
      add('no-module-let', i + 1, 'Module-level mutable state forbidden (`let` at top level); use `const`');
    }
  }
  if (/\bexport\s+default\b/.test(stripCode(content, false))) {
    add('no-default-export', 1, 'Default exports are forbidden; use named exports only');
  }
  if (path.posix.basename(rel) === 'index.js') {
    add('no-barrel', 1, 'Barrel/index.js files are forbidden; import concrete modules directly');
  }
  if (/©|copyright|license|apache|mit\b/i.test(lines.slice(0, 5).join('\n'))) {
    add('no-license', 1, 'License headers are forbidden; no boilerplate at top of file');
  }
  for (let i = 0; i < lines.length; i += 1) {
    if (/\*\s*@(type|typedef|template)\b/.test(lines[i])) {
      add('no-closure-jsdoc', i + 1, 'Closure JSDoc type annotations are forbidden');
    }
  }

  if (isEngineDir(rel)) {
    const domRe = new RegExp(`(?<![\\w$.])(${DOM_GLOBALS.join('|')})\\b(?!\\s*:)`);
    for (let i = 0; i < code.length; i += 1) {
      if (domRe.test(code[i])) add('engine-dom', i + 1, `DOM global referenced in engine module: ${lines[i].trim()}`);
    }
  }

  for (const spec of specs) {
    if ((spec.startsWith('.') || spec.startsWith('/')) && !spec.endsWith('.js')) {
      add('import-extension', 1, `Import missing .js extension: ${spec}`);
    }
  }

  const ownLeaf = leafOf(rel);
  for (const spec of specs) {
    const target = resolveSpec(rel, spec);
    if (target === null) continue;
    const t = srcRelative(target);

    const owner = leafOf(target);
    if (owner && !isTestFile(rel) && rel !== MAIN_FILE && owner !== ownLeaf) {
      const name = owner.split('/')[1];
      if (ownLeaf) {
        add('inter-leaf', 1, `Inter-feature edge: ${rel} imports ${spec} from ${name}/; zero imports between leaf folders`);
      } else {
        add('leaf-import', 1, `Import of ${spec} from non-_main.js file ${rel}; ${name}/ is imported exclusively by _main.js`);
      }
    }

    if (!isTestFile(rel) && isUiDir(rel)) {
      const banned = target === MAIN_FILE ? '_main.js' : UI_FORBIDDEN.find((d) => inDir(target, d));
      if (banned) add('ui-layering', 1, `UI layer violation: ${rel} imports ${spec} (${banned}; _main.js injects it)`);
    } else if (inDir(target, 'src/examples') && !inDir(rel, 'src/examples') && rel !== MAIN_FILE && !isTestFile(rel)) {
      add('ui-layering', 1, `examples/ is imported only by _main.js: ${rel} imports ${spec}`);
    }

    const isCore = inDir(t, 'core');
    const isCircuit = inDir(t, 'circuit');
    if (inDir(rel, 'src/core') && !isCore) {
      add('layering', 1, `Layer violation: core/ module ${rel} imports ${spec} (core/ may only import internal core/ files)`);
    }
    if (inDir(rel, 'src/circuit') && !isCore && !isCircuit) {
      add('layering', 1, `Layer violation: circuit/ module ${rel} imports ${spec} (circuit/ may only import core/ and circuit/)`);
    }
    if (inDir(rel, 'src/sim') || inDir(rel, 'src/measurement')) {
      if (!isCore && !isCircuit && !inDir(t, 'sim') && !inDir(t, 'measurement')) {
        add('layering', 1, `Layer violation: ${rel} imports ${spec} (may only import core/, circuit/, and own layer)`);
      }
    }
    if (inDir(rel, 'src/measurement') && inDir(t, 'gates')) {
      add('layering', 1, `Layer violation: measurement/ module ${rel} imports gates/ (measurement must never import gates)`);
    }
    if (inDir(rel, 'src/gates') && inDir(t, 'measurement')) {
      add('layering', 1, `Layer violation: gates/ module ${rel} imports measurement/ (gates must never import measurement)`);
    }
  }

  for (const spec of specs) {
    if (!/(^|\/)kernel\.js$/.test(spec)) continue;
    const esc = spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const nsRe = new RegExp(`import\\s+\\*\\s+as\\s+\\w+\\s+from\\s+['"]${esc}['"]`);
    if (!nsRe.test(content)) {
      add('kernel-namespace', 1, `kernel.js must be imported via namespace import (import * as Kernel from '${spec}')`);
    }
  }
  return errors;
}

// Lint a repository rooted at `root`. Returns { errors, fileCount }.
export function lintTree(root) {
  const files = [];
  for (const d of SCAN_DIRS) {
    const full = path.join(root, d);
    if (fs.existsSync(full)) files.push(...collectJsFiles(full));
  }
  const errors = [];
  const rels = new Set();
  for (const file of files) {
    const rel = toRel(root, file);
    rels.add(rel);
    errors.push(...lintFile(rel, fs.readFileSync(file, 'utf8')));
  }
  for (const rel of rels) {
    if (!rel.startsWith('src/')) continue;
    const testRel = rel.replace(/^src\//, 'test/').replace(/\.js$/, '.test.js');
    if (!rels.has(testRel)) {
      errors.push({ file: rel, line: 1, rule: 'mirrored-test', msg: `Missing mirrored test: ${testRel}` });
    }
  }
  const seen = new Set();
  const unique = errors.filter((e) => {
    const key = `${e.file}:${e.line}:${e.msg}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { errors: unique, fileCount: files.length };
}

function main() {
  const { errors, fileCount } = lintTree(process.cwd());
  if (errors.length > 0) {
    process.stderr.write(`Lint failed: ${errors.length} problem(s) across ${fileCount} file(s)\n`);
    for (const e of errors) process.stderr.write(`  ${e.file}:${e.line}: ${e.msg}\n`);
    process.exit(1);
  }
  process.stdout.write(`Lint passed: ${fileCount} file(s), 0 problems\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
