// Draws the editor in one file (examples/one-file-editor) into docs/pictures, as it opens on the built site, at a desk, once in
// each theme: for the head of the README, and half as wide for the site's own pages in a window with no room for the editor.
//
//   npm run site && node scripts/editor-picture.mjs
import { existsSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSite } from '../site/serve.mjs';
import { findChrome, startChrome } from '../src/audit/chrome.ts';
import { openPage } from '../src/audit/page.ts';
import { VIEWS } from '../src/audit/views.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'site', 'out');
if (!existsSync(path.join(out, 'editor/alone.html'))) throw new Error('there is no built site: npm ci --prefix site, then npm run site');

const server = createSite(out);
await new Promise((done) => server.listen(0, '127.0.0.1', () => done(undefined)));
const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
const chrome = await startChrome(findChrome());
/** The page being looked at: its picture is taken as a file, which the audit has no use for. */
let session = '';
/** @type {import('../src/audit/chrome.ts').Chrome} */
const heard = { ...chrome, send: (method, asks, of) => ((session = of ?? session), chrome.send(method, asks, of)) };
try {
  for (const view of VIEWS.filter((one) => one.size === 'desk')) {
    const page = await openPage(heard, { ...view, height: 760 });
    await page.open(`http://localhost:${port}/editor/alone`);
    /** @type {[name: string, asks: import('../src/audit/protocol.ts').Asks<'Page.captureScreenshot'>][]} */
    const pictures = [
      [`editor-${view.theme}.png`, { format: 'png' }],
      [`editor-small-${view.theme}.webp`, { format: 'webp', quality: 86, clip: { x: 0, y: 0, width: view.width, height: 760, scale: 0.5 } }],
    ];
    for (const [name, asks] of pictures) {
      const { data } = await chrome.send('Page.captureScreenshot', asks, session);
      const file = path.join(root, 'docs/pictures', name);
      writeFileSync(file, Buffer.from(data, 'base64'));
      console.log(`Drew docs/pictures/${name}, ${Math.round(statSync(file).size / 1000)} kB.`);
    }
    await page.close();
  }
} finally {
  await chrome.stop();
  server.close();
  server.closeAllConnections();
}
