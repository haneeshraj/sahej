// Previews the Sahaj panels in a browser, outside After Effects.
//
//   npm run preview [-- --port 5174] [-- --open]
//
// Builds the extension (dev mode), serves dist/dev.sahaj.ae on localhost and rebuilds when a file
// in src/ changes; open pages reload by themselves. Outside CEP the panel talks to the mock host in
// src/panel/host/mock.ts (a "Main Comp" with sample layers), so every page can be tried, but the
// results are simulated: nothing reaches After Effects.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist', 'dev.sahaj.ae');
const args = process.argv.slice(2);
const portArg = args.indexOf('--port');
const port = portArg >= 0 ? Number(args[portArg + 1]) : 5174;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};
// Added to served HTML pages: reload when a rebuild finishes.
const RELOAD = '<script>new EventSource("/__reload").onmessage = () => location.reload();</script>';
const listeners = new Set();

function build() {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(root, 'tools', 'build.mjs'), '--dev'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    child.on('close', (code) => {
      if (code === 0) console.log(`built at ${new Date().toLocaleTimeString()}`);
      else console.error(output.trim() + '\nbuild failed; fix the error and save again');
      resolve(code === 0);
    });
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname === '/__reload') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(': connected\n\n');
    listeners.add(res);
    req.on('close', () => listeners.delete(res));
    return;
  }
  const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const file = path.join(dist, rel);
  if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(file).toLowerCase();
  let body = fs.readFileSync(file);
  if (ext === '.html') body = Buffer.from(body.toString('utf8').replace('</body>', RELOAD + '</body>'));
  res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(body);
});

if (!(await build()) && !fs.existsSync(path.join(dist, 'index.html'))) process.exit(1);

server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${port} is in use: try npm run preview -- --port ${port + 1}` : String(e));
  process.exit(1);
});
server.listen(port, '127.0.0.1', () => {
  const base = `http://localhost:${port}`;
  console.log(`Sahaj      ${base}/index.html\nSahaj Mini ${base}/mini.html\n(mock host: results are simulated; Ctrl+C stops)`);
  if (args.includes('--open')) {
    const [cmd, cmdArgs] =
      process.platform === 'win32' ? ['cmd', ['/c', 'start', '', base + '/index.html']] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [base + '/index.html']];
    spawn(cmd, cmdArgs, { stdio: 'ignore', detached: true }).unref();
  }
});

// Rebuild after changes, one build at a time; a change during a build queues one more.
let timer = null;
let building = false;
let again = false;
async function rebuild() {
  if (building) {
    again = true;
    return;
  }
  building = true;
  const ok = await build();
  building = false;
  if (ok) for (const res of listeners) res.write('data: reload\n\n');
  if (again) {
    again = false;
    rebuild();
  }
}
fs.watch(path.join(root, 'src'), { recursive: true }, () => {
  clearTimeout(timer);
  timer = setTimeout(rebuild, 150);
});
