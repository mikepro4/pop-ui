// Draws the pictures of docs/pictures that are of the built site, once in each theme: the editor in one file as it opens, for the
// head of the README, and half as wide for the site's own pages in a window with no room for the editor; and a few of the parts,
// side by side as they stand on the wall of all of them. And once, light, what a link to the site shows (site/src/link.ts).
//
//   npm run site && node scripts/site-pictures.mjs
import { existsSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSite } from '../site/serve.mjs';
import { LINK } from '../site/src/link.ts';
import { findChrome, startChrome } from '../src/audit/chrome.ts';
import { openPage } from '../src/audit/page.ts';
import { VIEWS } from '../src/audit/views.ts';

/** The parts in the picture of parts: its columns, each as wide as the widest in it needs to be whole. @type {[number, ...string[]][]} */
const PARTS = [[640, 'curve-editor', 'scenes-view'], [288, 'colour-picker', 'value-row', 'layers'], [300, 'spring-pad', 'stops', 'dial']];
/** The wall with those alone, each with its name and nothing else said. What room is left in a column its parts share. */
const FEW = `
  .doc-head, .wall-head, .wall-bar, .doc-foot, #parts-all > :not(.few), .wall-tile__says p { display: none !important }
  .doc { max-width: none !important; margin: 0 !important; padding: 0 !important }
  .few { display: flex; gap: 14px; box-sizing: border-box; width: max-content; padding: 24px 24px 18px }
  .few > div { display: flex; flex-direction: column; gap: 18px }
  .few .wall-tile { display: grid !important; flex: auto; grid-template-rows: minmax(0, 1fr) auto !important; min-width: 0 }
  .wall-tile__stage { height: auto !important; min-height: 0 !important }
  .wall-tile__says { min-height: 0 !important; padding-top: 8px !important }
`;

/** The window a link's picture is drawn in: the smallest of its shape in which the editor opens with every row of its timeline in sight. */
const CARD = 1320;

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

/** @param {string} name @param {import('../src/audit/protocol.ts').Asks<'Page.captureScreenshot'>} asks */
async function draw(name, asks) {
  const { data } = await chrome.send('Page.captureScreenshot', asks, session);
  const file = path.join(root, 'docs/pictures', name);
  writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(`Drew docs/pictures/${name}, ${Math.round(statSync(file).size / 1000)} kB.`);
}

/** In the page: goes down the whole wall, so that each part runs, puts those few side by side, and says how large they stand. @param {string} css @param {typeof PARTS} columns */
const few = async (css, columns) => {
  const wait = (/** @type {number} */ ms) => new Promise((done) => setTimeout(done, ms));
  for (let y = 0; y < document.documentElement.scrollHeight; y += 500) {
    scrollTo(0, y);
    await wait(120);
  }
  const box = (/** @type {Element[]} */ ...held) => {
    const one = document.createElement('div');
    one.append(...held);
    return one;
  };
  const tile = (/** @type {string} */ part) => {
    const one = document.querySelector(`.wall-tile[aria-labelledby="tile-${part}"]`);
    if (!one) throw new Error(`there is no ${part} on the wall`);
    return one;
  };
  const sheet = box(...columns.map(([width, ...parts]) => {
    const column = box(...parts.map(tile));
    column.style.width = `${width}px`;
    return column;
  }));
  sheet.className = 'few';
  document.querySelector('#parts-all')?.prepend(sheet);
  const said = new CSSStyleSheet();
  said.replaceSync(css);
  document.adoptedStyleSheets.push(said);
  scrollTo(0, 0);
  await wait(1200);
  const { x, y, width, height } = sheet.getBoundingClientRect();
  if (x || y) throw new Error(`something stands before the sheet: it begins at ${x}, ${y}`);
  return { x, y, width, height };
};

try {
  for (const view of VIEWS.filter((one) => one.size === 'desk')) {
    const editor = await openPage(heard, { ...view, height: 760 });
    await editor.open(`http://localhost:${port}/editor/alone`);
    await draw(`editor-${view.theme}.png`, { format: 'png' });
    await draw(`editor-small-${view.theme}.webp`, { format: 'webp', quality: 86, clip: { x: 0, y: 0, width: view.width, height: 760, scale: 0.5 } });
    await editor.close();
    if (view.theme === 'light') {
      const scale = LINK.width / CARD;
      const card = await openPage(heard, { ...view, width: CARD, height: Math.round(LINK.height / scale), scale });
      await card.open(`http://localhost:${port}/editor/alone`);
      await draw('link.png', { format: 'png' });
      await card.close();
    }

    const wall = await openPage(heard, { ...view, height: 1000 });
    await wall.open(`http://localhost:${port}/components`);
    const { result, exceptionDetails } = await chrome.send('Runtime.evaluate', { expression: `(${few})(${JSON.stringify(FEW)}, ${JSON.stringify(PARTS)})`, awaitPromise: true, returnByValue: true }, session);
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    const sheet = /** @type {{ x: number, y: number, width: number, height: number }} */ (result.value);
    await draw(`parts-${view.theme}.png`, { format: 'png', captureBeyondViewport: true, clip: { ...sheet, scale: 1 } });
    await wall.close();
  }
} finally {
  await chrome.stop();
  server.close();
  server.closeAllConnections();
}
