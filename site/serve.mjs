// The server of ui.poppp.design: it serves a folder of static files and nothing else.
//
// It serves `site/out` when a build has put a first page there and `site/public` otherwise (the holding page): a build
// that failed leaves the site standing. It has no dependency, keeps no state, sets no cookie, reads no secret and calls no other
// service. It answers GET and HEAD only.
//
// Caching: the build puts a hash of a script's, a stylesheet's or a picture's content in its name (page-XXXXXXXX.js), so
// such a file never changes under its name and is kept a year, immutable. Everything else, the HTML first, is asked for
// again each time (no-cache), so a deploy is seen at once and new HTML never meets an old script.
//
// Size: where the build left a file compressed beside it (.br, .gz), a browser that takes it is sent that.
//
//   node site/serve.mjs            on $PORT, or 4391 when none is given
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const built = path.join(here, 'out');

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

/** The same on every answer. The site is one origin's files: nothing may frame it, and it loads nothing from elsewhere.
 *  `blob:` is for pictures alone: one made in the page itself, a file its reader chose (PictureField) or a drawn cursor (TurnHandle). */
const ALWAYS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

/** The texts for programs say what the pages say: a search is to lead to the page. */
const FOR_PROGRAMS = new Set(['.md', '.txt', '.json']);

/** A script, a stylesheet, a typeface or a picture whose name carries the build's hash of its content. */
const HASHED = /-[A-Za-z0-9]{8,}\.(?:js|css|woff2|webp|png)$/;

/** Next's own, whose every name is made from what it holds. */
const EXPORTED = /[\\/]_next[\\/]static[\\/]/;

/** How long a file may be kept: a year, immutable, when its name changes with its content; otherwise ask each time. */
export function cacheFor(/** @type {string} */ file) {
  return HASHED.test(path.basename(file)) || EXPORTED.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache';
}

/** The file a path names in `root`, or null: never anything outside the served folder. */
function fileFor(/** @type {string} */ root, /** @type {string} */ pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  // A compressed copy is no address of its own.
  if (decoded.includes('\0') || /\.(?:br|gz)$/.test(decoded)) return null;
  const wanted = path.normalize(path.join(root, decoded)).replace(/(?<=.)[\\/]$/, '');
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

/**
 * The file as this browser is best sent it: a compressed copy where there is one it takes.
 * @returns {{ body: string, headers: Record<string, string> }}
 */
function packed(/** @type {string} */ file, /** @type {string} */ takes) {
  const taken = new Set(takes.split(',').map((one) => one.trim()).filter((one) => !/;\s*q=0(?:\.0*)?$/.test(one)).map((one) => one.split(';')[0]));
  const vary = 'accept-encoding';
  if (taken.has('br') && existsSync(`${file}.br`)) return { body: `${file}.br`, headers: { vary, 'content-encoding': 'br' } };
  if (taken.has('gzip') && existsSync(`${file}.gz`)) return { body: `${file}.gz`, headers: { vary, 'content-encoding': 'gzip' } };
  return { body: file, headers: { vary } };
}

/**
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {Record<string, string | number>} headers
 * @param {string | null} file
 * @param {boolean} head
 */
function send(res, status, headers, file, head) {
  res.writeHead(status, { ...ALWAYS, ...headers });
  if (head || !file) return res.end();
  // Either end that breaks off lets go of the other, and is an error of this answer alone.
  pipeline(createReadStream(file), res, () => {});
}

/** The folder served: what was built, when it holds a first page. */
const folder = () => (existsSync(path.join(built, 'index.html')) ? built : path.join(here, 'public'));

/** An answer of one line. @param {import('node:http').ServerResponse} res @param {number} status @param {string} says @param {boolean} head */
function plain(res, status, says, head) {
  res.writeHead(status, { ...ALWAYS, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
  res.end(head ? undefined : says);
}

/** The site's server over `root` (site/out when it is built, site/public otherwise); not yet listening. */
export function createSite(root = folder()) {
  const answer = (/** @type {import('node:http').IncomingMessage} */ req, /** @type {import('node:http').ServerResponse} */ res) => {
    const head = req.method === 'HEAD';
    const url = URL.parse(req.url ?? '/', 'http://site');
    if (!url) return plain(res, 400, 'That address cannot be read.\n', head);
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
    const file = fileFor(root, url.pathname);
    // The 404 page is only ever the answer to something missing, with its status: never a 200 for /404.
    if (file && path.basename(file) !== '404.html') {
      const ext = /** @type {keyof typeof TYPES} */ (path.extname(file).toLowerCase());
      const type = TYPES[ext] ?? 'application/octet-stream';
      const { body, headers } = packed(file, String(req.headers['accept-encoding'] ?? ''));
      return send(res, 200, { ...secure, ...(FOR_PROGRAMS.has(ext) ? { 'x-robots-tag': 'noindex' } : {}), ...headers, 'content-type': type, 'cache-control': cacheFor(file), 'content-length': statSync(body).size }, body, head);
    }
    const missing = fileFor(root, '/404.html');
    if (missing) return send(res, 404, { ...secure, 'content-type': TYPES['.html'], 'cache-control': 'no-cache', 'content-length': statSync(missing).size }, missing, head);
    res.writeHead(404, { ...ALWAYS, ...secure, 'content-type': 'text/plain; charset=utf-8' });
    res.end(head ? undefined : 'Not found.\n');
  };
  return createServer((req, res) => {
    // Whatever goes wrong in one answer ends that answer, never the server.
    try {
      answer(req, res);
    } catch {
      if (res.headersSent) res.destroy();
      else plain(res, 500, 'Something went wrong here.\n', req.method === 'HEAD');
    }
  });
}

// Run as the program (npm start, the Procfile), it listens; imported (by its test), it only gives createSite.
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const port = Number(process.env.PORT) || 4391;
  const root = folder();
  createSite(root).listen(port, () => {
    console.log(`serving ${path.relative(process.cwd(), root) || '.'} on port ${port}`);
  });
}
