#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';

const MAX_LOGS = 10;

const root = process.cwd();
const tmpDir = path.join(root, '.tmp');
const logDir = path.join(tmpDir, 'test_logs');

fs.mkdirSync(tmpDir, { recursive: true });
fs.mkdirSync(logDir, { recursive: true });

const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
const logPath = path.join(logDir, `${id}.log`);

const shortout = process.argv.slice(2).includes('shortout');

const stdoutChunks = [];
const stderrChunks = [];

function escapeRegExp(s) {
  return s.replace(/[.+^${}()|[\]\\]/g, '\\$&');
}

function segmentRegExp(seg) {
  return new RegExp('^' + escapeRegExp(seg).replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + '$');
}

// Expands * and ? in any path segment (no ** support).
function glob(pattern) {
  if (!/[*?[]/.test(pattern)) return [pattern];
  let bases = [pattern.startsWith('/') ? '/' : ''];
  for (const seg of pattern.split('/').filter((s) => s !== '')) {
    const next = [];
    for (const base of bases) {
      if (!/[*?]/.test(seg)) { next.push(path.join(base, seg)); continue; }
      const re = segmentRegExp(seg);
      let entries = [];
      try { entries = fs.readdirSync(base || '.'); } catch { entries = []; }
      for (const e of entries) if (re.test(e)) next.push(path.join(base, e));
    }
    bases = next;
  }
  return bases.filter((f) => fs.existsSync(f));
}

const rawArgs = process.argv.slice(2).filter((a) => a !== 'shortout');

// Recursive walk for every test file; dot-directories and helper modules are skipped.
function walkTests(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkTests(full));
    else if (e.name.endsWith('.test.js')) out.push(full);
  }
  return out.sort();
}

const files = [];
if (rawArgs.length === 0) {
  files.push(...walkTests(path.join(root, 'test')).map((f) => path.relative(root, f)));
} else {
  for (const arg of rawArgs) {
    const matched = glob(arg);
    if (matched.length === 0) {
      process.stderr.write(`run-tests: no test files matched: ${arg}\n`);
      process.exit(1);
    }
    files.push(...matched);
  }
}

const nodeArgs = ['--test', ...files];

const child = spawn('node', nodeArgs, {
  stdio: ['inherit', 'pipe', 'pipe'],
});

child.stdout.on('data', (d) => {
  stdoutChunks.push(d);
  if (!shortout) process.stdout.write(d);
});
child.stderr.on('data', (d) => {
  stderrChunks.push(d);
  if (!shortout) process.stderr.write(d);
});

function finish(code) {
  const fullOut = Buffer.concat(stdoutChunks).toString('utf8');
  const fullErr = Buffer.concat(stderrChunks).toString('utf8');
  const full = fullOut + fullErr;

  const logStream = fs.createWriteStream(logPath, { encoding: 'utf8' });
  logStream.write(full);
  logStream.end(() => {
    const entries = fs.readdirSync(logDir)
      .filter((f) => f.endsWith('.log'))
      .map((f) => ({
        name: f,
        mtime: fs.statSync(path.join(logDir, f)).mtimeMs,
      }))
      .sort((a, b) => b.mtime - a.mtime);
    for (const f of entries.slice(MAX_LOGS)) {
      fs.unlinkSync(path.join(logDir, f.name));
    }

    if (shortout) {
      const lines = full.split(/\r?\n/);
      const errorIds = lines.filter((l) =>
        /^not ok/.test(l) || /^# fail [1-9]/.test(l) || /^# tests/.test(l)
      );
      const tail = lines.slice(-15);
      const seen = new Set();
      const deduped = [...errorIds, ...tail].filter((l) => {
        if (seen.has(l)) return false;
        seen.add(l);
        return true;
      });
      if (deduped.length > 0) {
        process.stdout.write(deduped.join('\n') + '\n');
      } else {
        process.stdout.write('(no error identifiers found)\n');
      }
      process.stdout.write(
        `\nFull output retained; use 'npm run retrive ${id}' to revisit it.\n`
      );
    } else {
      console.log(`\nUse 'npm run retrive ${id}' to revisit the full output of this test`);
    }

    process.exit(code === null ? 1 : code);
  });
}

child.on('close', finish);
child.on('error', () => finish(1));
