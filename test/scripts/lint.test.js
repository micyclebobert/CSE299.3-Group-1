import { test } from 'node:test';
import { ok, strictEqual, deepStrictEqual } from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { lintTree, lintFile, countLines, findImportSpecifiers, stripCode } from '../../scripts/lint.js';

const REAL_ROOT = process.cwd();
const Q = "'";
const DEFAULT = 'export ' + 'default';

function makeTree(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'simqc-lint-'));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return root;
}

function rulesFor(files) {
  const root = makeTree(files);
  try {
    return lintTree(root).errors.filter((e) => e.rule !== 'mirrored-test').map((e) => e.rule);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test('lint passes on the real repository', () => {
  const { errors, fileCount } = lintTree(REAL_ROOT);
  deepStrictEqual(errors, []);
  ok(fileCount > 100);
});

test('a clean fixture tree produces no errors', () => {
  deepStrictEqual(rulesFor({ 'src/core/a.js': 'export const a = 1;\n' }), []);
});

test('engine DOM globals are flagged, property access and comments are not', () => {
  for (const g of ['window', 'document', 'localStorage', 'sessionStorage', 'location', 'navigator']) {
    deepStrictEqual(rulesFor({ 'src/core/a.js': `export const a = typeof ${g};\n` }), ['engine-dom'], g);
  }
  for (const dir of ['circuit', 'sim', 'measurement']) {
    deepStrictEqual(rulesFor({ [`src/${dir}/a.js`]: 'export const a = window;\n' }), ['engine-dom'], dir);
  }
  deepStrictEqual(rulesFor({ 'src/core/a.js': 'export const a = (x) => x.location;\n// the location of a window\n' }), []);
  deepStrictEqual(rulesFor({ 'src/core/a.js': 'export const a = { location: 1 };\n' }), []);
  deepStrictEqual(rulesFor({ 'src/ui/a.js': 'export const a = window;\n' }), []);
});

test('gates/ imported outside _main.js is flagged, _main.js is allowed', () => {
  const gate = { 'src/gates/g.js': 'export const g = 1;\n' };
  deepStrictEqual(rulesFor({ ...gate, 'src/ui/u.js': "import { g } from '../gates/g.js';\nexport const u = g;\n" }), ['leaf-import']);
  deepStrictEqual(rulesFor({ ...gate, 'src/_main.js': "import { g } from './gates/g.js';\nexport const m = g;\n" }), []);
});

test('inter-leaf imports are flagged for static, export-from and dynamic forms', () => {
  const dbg = { 'src/debugger/d.js': 'export const d = 1;\n' };
  const variants = {
    static: "import { d } from '../debugger/d.js';\nexport const i = d;\n",
    exportFrom: "export { d } from '../debugger/d.js';\n",
    exportStar: "export * from '../debugger/d.js';\n",
    dynamic: "export const load = () => import('../debugger/d.js');\n",
  };
  for (const [name, src] of Object.entries(variants)) {
    deepStrictEqual(rulesFor({ ...dbg, 'src/inspector/i.js': src }), ['inter-leaf'], name);
  }
  deepStrictEqual(rulesFor({ ...dbg, 'src/debugger/e.js': "import { d } from './d.js';\nexport const e = d;\n" }), []);
});

test('import specifier detection covers all forms', () => {
  const src = [
    "import a from './a.js';",
    "import './b.js';",
    "export { c } from './c.js';",
    "export * as d from './d.js';",
    "const e = await import('./e.js');",
    "// import x from './comment.js';",
  ].join('\n');
  deepStrictEqual(findImportSpecifiers(src).sort(), ['./a.js', './b.js', './c.js', './d.js', './e.js']);
});

test('layering violations are flagged', () => {
  deepStrictEqual(rulesFor({
    'src/circuit/c.js': 'export const c = 1;\n',
    'src/core/k.js': "import { c } from '../circuit/c.js';\nexport const k = c;\n",
  }), ['layering']);
  deepStrictEqual(rulesFor({
    'src/sim/s.js': 'export const s = 1;\n',
    'src/circuit/c.js': "import { s } from '../sim/s.js';\nexport const c = s;\n",
  }), ['layering']);
});

test('default exports are flagged', () => {
  deepStrictEqual(rulesFor({ 'src/core/a.js': `${DEFAULT} 1;\n` }), ['no-default-export']);
  deepStrictEqual(rulesFor({ 'src/core/a.js': `// ${DEFAULT} is banned\nexport const a = 1;\n` }), []);
});

test('file size cap is 400 lines and ignores the trailing newline', () => {
  const body = (n) => 'export const a = 1;\n' + '// x\n'.repeat(n - 1);
  deepStrictEqual(rulesFor({ 'src/core/a.js': body(400) }), []);
  deepStrictEqual(rulesFor({ 'src/core/a.js': body(401) }), ['max-lines']);
  strictEqual(countLines('a\nb\n'), 2);
  strictEqual(countLines('a\nb'), 2);
  strictEqual(countLines(''), 0);
});

test('var, module-level let, barrels and missing .js extension are flagged', () => {
  deepStrictEqual(rulesFor({ 'src/core/a.js': 'va' + 'r x = 1;\nexport const a = x;\n' }), ['no-var']);
  deepStrictEqual(rulesFor({ 'src/core/a.js': 'let x = 1;\nexport const a = x;\n' }), ['no-module-let']);
  deepStrictEqual(rulesFor({ 'src/core/index.js': 'export const a = 1;\n' }), ['no-barrel']);
  deepStrictEqual(rulesFor({
    'src/core/b.js': 'export const b = 1;\n',
    'src/core/a.js': `import { b } from ${Q}./b${Q};\nexport const a = b;\n`,
  }), ['import-extension']);
});

test('stripCode keeps line structure', () => {
  const out = stripCode("a /* x\ny */ b // c\n'str'\n", false);
  strictEqual(out.split('\n').length, 4);
  ok(!out.includes('str'));
});

test('ui layers may not import _main.js, algorithms/ or examples/', () => {
  const targets = { 'src/_main.js': 'export const m = 1;\n', 'src/algorithms/a.js': 'export const a = 1;\n', 'src/examples/e.js': 'export const e = 1;\n' };
  const rels = { 'src/_main.js': '../../_main.js', 'src/algorithms/a.js': '../../algorithms/a.js', 'src/examples/e.js': '../../examples/e.js' };
  for (const dir of ['ui/x', 'canvas', 'editor', 'state']) {
    for (const [file, spec] of Object.entries(rels)) {
      const importer = dir.includes('/') ? spec : spec.replace('../../', '../');
      const name = path.posix.basename(file, '.js');
      deepStrictEqual(rulesFor({ [file]: targets[file], [`src/${dir}/u.js`]: `import { ${name[0]} } from '${importer}';\nexport const u = ${name[0]};\n` }), ['ui-layering'], `${dir} -> ${file}`);
    }
  }
  deepStrictEqual(rulesFor({ 'src/examples/e.js': 'export const e = 1;\n', 'src/_main.js': "import { e } from './examples/e.js';\nexport const m = e;\n" }), []);
  deepStrictEqual(rulesFor({ 'src/algorithms/a.js': 'export const a = 1;\n', 'src/examples/e.js': "import { a } from '../algorithms/a.js';\nexport const e = a;\n" }), []);
});

test('examples/ may only be imported by _main.js (and itself)', () => {
  const e = { 'src/examples/e.js': 'export const e = 1;\n' };
  deepStrictEqual(rulesFor({ ...e, 'src/sim/s.js': "import { e } from '../examples/e.js';\nexport const s = e;\n" }).includes('ui-layering'), true);
});

const rulesOf = (rel, src) => lintFile(rel, src).map((e) => e.rule);
const VAR = 'va' + 'r';

test('stripCode: a quote inside a regex does not open a string', () => {
  const src = "const re = /['\"]/;\n" + VAR + ' hidden = 1;\n';
  ok(rulesOf('src/core/z.js', src).includes('no-var'));
  ok(stripCode(src, false).includes(VAR + ' hidden'));
});

test('stripCode: regex with // and /* sequences is not a comment', () => {
  const src = 'const a = /https?:\\/\\/x|\\/\\*/g;\nconst b = /[/]\\/\\//;\n' + VAR + ' hidden = 1;\n';
  const out = stripCode(src, false);
  strictEqual(out.split('\n').length, src.split('\n').length);
  ok(out.includes(VAR + ' hidden'));
  ok(stripCode(src, true).includes('https?'));
  ok(!out.includes('https?'));
});

test('stripCode: division stays code', () => {
  const src = 'const a = b / c; const d = x[i] / 2; const e = (f) / 2; const g = h / 2 / 3;\n' + VAR + ' v = 1; // /q\n';
  ok(rulesOf('src/core/z.js', src).includes('no-var'));
  ok(stripCode(src, false).includes('b / c'));
  ok(stripCode(src, false).includes('(f) / 2'));
  const postfix = 'const r = i++ / 2; const s = j-- / 3; ' + VAR + ' w = "x";\n';
  ok(stripCode(postfix, false).includes('i++ / 2; const s = j-- / 3; ' + VAR + ' w'));
  ok(rulesOf('src/core/z.js', postfix).includes('no-var'));
});

test('stripCode: regex after keyword and template strings', () => {
  const src = 'function f(s) { return /"/.test(s); }\n' + VAR + ' v = `a/${1}/b`;\n';
  ok(rulesOf('src/core/z.js', src).includes('no-var'));
  ok(!stripCode('const t = `x ' + VAR + ' y`;\n', false).includes(VAR));
});

test('no-module-let flags export let', () => {
  ok(rulesOf('src/core/z.js', 'export let x = 0;\n').includes('no-module-let'));
  ok(rulesOf('src/core/z.js', 'let x = 0;\n').includes('no-module-let'));
  ok(!rulesOf('src/core/z.js', 'export const x = 0;\n').includes('no-module-let'));
});
