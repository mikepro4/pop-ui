// The server of ui.poppp.design: it serves a folder of static files and nothing else.
//
// It serves `site/out` when that folder exists (the built documentation, later) and `site/public` otherwise (the
// holding page, now). It has no dependency, keeps no state, sets no cookie, reads no secret and calls no other
// service. It answers GET and HEAD only.
//
//   node site/serve.mjs            on $PORT, or 4391 when none is given
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const built = path.join(here, 'out');
const root = existsSync(built) ? built : path.join(here, 'public');
const port = Number(process.env.PORT) || 4391;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

/** The same on every answer. The site is one origin's files: nothing may frame it, and it loads nothing from elsewhere. */
const ALWAYS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

/** The file a path names, or null: never anything outside the served folder. */
function fileFor(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const wanted = path.normalize(path.join(root, decoded));
  if (wanted !== root && !wanted.startsWith(root + path.sep)) return null;
  for (const candidate of [wanted, wanted + '.html', path.join(wanted, 'index.html')]) {
    try {
      if (statSync(candidate).isFile()) return candidate;
    } catch {
      // not there: try the next
    }
  }
  return null;
}

function send(res, status, headers, file, head) {
  res.writeHead(status, { ...ALWAYS, ...headers });
  if (head || !file) return res.end();
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
}

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://site');
  const head = req.method === 'HEAD';
  if (req.method !== 'GET' && !head) {
    res.writeHead(405, { ...ALWAYS, allow: 'GET, HEAD', 'content-type': 'text/plain; charset=utf-8' });
    return res.end('Only GET and HEAD.\n');
  }
  // Behind the host's router a plain request says so in this header: send it on to https, and say to keep to it.
  const proto = req.headers['x-forwarded-proto'];
  if (proto === 'http' && req.headers.host) {
    res.writeHead(308, { ...ALWAYS, location: `https://${req.headers.host}${url.pathname}${url.search}` });
    return res.end();
  }
  const secure = proto === 'https' ? { 'strict-transport-security': 'max-age=31536000' } : {};
  if (url.pathname === '/healthz') {
    res.writeHead(200, { ...ALWAYS, ...secure, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(head ? undefined : 'ok\n');
  }
  const file = fileFor(url.pathname);
  if (file) {
    const ext = path.extname(file).toLowerCase();
    const type = TYPES[ext] ?? 'application/octet-stream';
    // Pages are asked for again each time; files with a name that changes when they do may be kept.
    const cache = ext === '.html' || ext === '.json' || ext === '.txt' ? 'no-cache' : 'public, max-age=3600';
    return send(res, 200, { ...secure, 'content-type': type, 'cache-control': cache, 'content-length': statSync(file).size }, file, head);
  }
  const missing = fileFor('/404.html');
  if (missing) return send(res, 404, { ...secure, 'content-type': TYPES['.html'], 'cache-control': 'no-cache', 'content-length': statSync(missing).size }, missing, head);
  res.writeHead(404, { ...ALWAYS, ...secure, 'content-type': 'text/plain; charset=utf-8' });
  res.end(head ? undefined : 'Not found.\n');
}).listen(port, () => {
  console.log(`serving ${path.relative(process.cwd(), root) || '.'} on port ${port}`);
});
