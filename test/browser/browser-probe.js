import { execSync } from 'child_process';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import http from 'node:http';
import net from 'node:net';

const MIME_BY_EXT = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

export const candidateCommands = [
  'chromium',
  'chromium-browser',
  'google-chrome-stable',
  'google-chrome',
  'firefox',
  'firefox-esr',
];

const commonPaths = [
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/usr/bin/firefox',
  '/usr/bin/firefox-esr',
  '/opt/google/chrome/chrome',
];

function commandAvailable(cmd) {
  try {
    execSync(`command -v ${cmd} >/dev/null 2>&1`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function pathAvailable(p) {
  try {
    fs.accessSync(p, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function readVersion(binary) {
  try {
    const out = execSync(`${binary} --version`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return out.trim().split('\n')[0];
  } catch {
    return undefined;
  }
}

export function findBrowser() {
  const checked = [];
  for (const cmd of candidateCommands) {
    const found = commandAvailable(cmd);
    checked.push({ command: cmd, found, source: 'PATH' });
    if (found) return { binary: cmd, source: 'PATH', checked };
  }
  for (const p of commonPaths) {
    const found = pathAvailable(p);
    checked.push({ command: p, found, source: 'path' });
    if (found) return { binary: p, source: 'path', checked };
  }
  return { binary: null, source: null, checked };
}

export function probeBrowser() {
  const found = findBrowser();
  let version = undefined;
  let reason = 'no browser binary found';
  if (found.binary) {
    version = readVersion(found.binary);
    reason = 'browser runtime available';
  } else {
    const names = found.checked.map((c) => c.command).join(', ');
    reason = `no browser runtime available (checked ${names})`;
  }
  return {
    found: !!found.binary,
    binary: found.binary,
    version,
    source: found.source,
    candidatesChecked: found.checked,
    reason,
    node: { version: process.version, platform: process.platform, arch: process.arch },
    websocket: typeof WebSocket !== 'undefined',
    fetch: typeof fetch !== 'undefined',
  };
}

/**
 * Start a lightweight static HTTP server serving `rootDir` on an ephemeral
 * port. Used because chromium blocks `file://` navigation in headless mode.
 * @param {string} rootDir - directory to serve
 * @returns {{ server: http.Server, port: number, close: () => void }}
 */
export function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const safe = path.normalize(path.join(rootDir, req.url === '/' ? '/index.html' : req.url));
      if (!safe.startsWith(path.resolve(rootDir) + path.sep) && safe !== path.resolve(rootDir)) {
        res.writeHead(403);
        res.end('forbidden');
        return;
      }
      fs.stat(safe, (err, st) => {
        if (err || !st.isFile()) {
          res.writeHead(404);
          res.end('not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': MIME_BY_EXT[path.extname(safe).toLowerCase()] || 'application/octet-stream' });
        fs.createReadStream(safe).pipe(res);
      });
    });
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      resolve({ server, port, close: () => new Promise((r) => server.close(r)) });
    });
    server.on('error', reject);
  });
}

/**
 * Check whether a TCP port is available on 127.0.0.1.
 * Works cross-platform (Linux, macOS, Windows).
 * @param {number} port
 * @returns {Promise<boolean>}
 */
function isPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.on('error', () => resolve(false));
    server.listen(port, '127.0.0.1', () => {
      server.close(() => resolve(true));
    });
  });
}

/**
 * Return the preferred port if available, otherwise an OS-assigned free port.
 * @param {number} preferredPort
 * @returns {Promise<number>}
 */
async function findAvailablePort(preferredPort) {
  if (await isPortAvailable(preferredPort)) {
    return preferredPort;
  }
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

export async function launchBrowser(binary, htmlFile, preferredPort) {
  const abs = path.resolve(process.cwd(), htmlFile);
  const rootDir = path.dirname(abs);
  const { server, port: httpPort, close } = await startStaticServer(rootDir);
  const fileUrl = `http://127.0.0.1:${httpPort}/index.html`;
  const port = await findAvailablePort(preferredPort);
  const args = [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    '--remote-debugging-address=127.0.0.1',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--allow-file-access-from-files',
    fileUrl,
  ];
  let stderrBuffer = '';
  const proc = spawn(binary, args, {
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  proc.stderr.on('data', (d) => {
    stderrBuffer += d.toString('utf8');
  });
  return {
    proc,
    port,
    url: `http://127.0.0.1:${port}`,
    abs,
    fileUrl,
    server,
    httpPort,
    close,
    stderr: () => stderrBuffer,
    kill: async () => {
      // Terminate chromium immediately (SIGTERM can be intercepted) and drop
      // its stderr pipe so the child-process handle can be reaped.
      try {
        proc.kill('SIGKILL');
      } catch {
        /* ignore */
      }
      try {
        proc.stderr?.destroy();
      } catch {
        /* ignore */
      }
      // Drop every connection chromium may hold to the static server, then stop
      // listening. Fire-and-forget close() so teardown can never block the
      // event loop; the server will drain on its own.
      try {
        server.closeAllConnections?.();
      } catch {
        /* ignore */
      }
      try {
        server.close();
      } catch {
        /* ignore */
      }
    },
  };
}
