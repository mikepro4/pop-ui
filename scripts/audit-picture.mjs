// Draws what `pop-ui audit` says of a page into docs/pictures: its own words, set as text in an SVG, once for a light page and once
// for a dark one. For docs/audit.md the page is the one with a fault of each kind that the audit's own test looks at
// (src/audit/fixtures/faults.html); for the README it is the same page mended (clean.html), with a few of its mends taken back.
//
//   node scripts/audit-picture.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COLUMNS = 92;
/** What is said of the page is said of this address. */
const ADDRESS = 'http://localhost:3000';

const page = (/** @type {string} */ name) => readFileSync(path.join(root, 'src/audit/fixtures', name), 'utf8');
/** What is taken back in the README's page: a pale title, two buttons with no name that are too small, and a table as wide as it likes. @type {[string | RegExp, string][]} */
const BACK = [['.hero h1 { margin: 0; color: #3a2408;', '.hero h1 { margin: 0; color: #fff;'], ['.icon { width: 44px; height: 44px; padding: 13px;', '.icon { width: 18px; height: 18px; padding: 0;'], [/ aria-label="Remove [^"]+"/g, ''], ['.scroller { overflow-x: auto; }', '']];
const few = BACK.reduce((was, [mend, fault]) => {
  const now = was.replace(mend, fault);
  if (now === was) throw new Error(`clean.html has no ${mend}`);
  return now;
}, page('clean.html'));

/** What the audit says of a page. */
async function auditOf(/** @type {string} */ html) {
  const server = createServer((_, answer) => answer.setHeader('content-type', 'text/html; charset=utf-8').end(html));
  await new Promise((done) => server.listen(0, '127.0.0.1', () => done(undefined)));
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
  const child = spawn(process.execPath, [path.join(root, 'src/cli.ts'), 'audit', `http://localhost:${port}`], { env: { ...process.env, FORCE_COLOR: '1', COLUMNS: String(COLUMNS) }, stdio: ['ignore', 'pipe', 'inherit'] });
  let said = '';
  for await (const part of child.stdout.setEncoding('utf8')) said += part;
  server.close();
  server.closeAllConnections();
  if (!said) process.exit(2);
  return said.replaceAll(`http://localhost:${port}`, ADDRESS);
}

const [STEP, LINE, SIZE, PAD] = [7.8, 19, 13, 20];
const plain = (/** @type {string} */ text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
/** A line of the terminal, its colours as classes. */
const drawn = (/** @type {string} */ line) => {
  let at = '';
  return line.split(/\x1b\[(\d+)m/).map((part, i) => {
    if (i % 2) at = { 1: 'strong', 2: 'quiet', 36: 'place' }[part] ?? '';
    return i % 2 || !part ? '' : at ? `<tspan class="${at}">${plain(part)}</tspan>` : plain(part);
  }).join('');
};
const LOOKS = {
  light: { ground: '#f6f7f9', line: '#e2e4e9', ink: '#17181c', quiet: '#646874', place: '#1a5fc4' },
  dark: { ground: '#15161a', line: '#2a2c33', ink: '#ececf0', quiet: '#9094a1', place: '#7db4ff' },
};
mkdirSync(path.join(root, 'docs/pictures'), { recursive: true });
for (const [picture, html] of Object.entries({ audit: page('faults.html'), 'audit-few': few })) {
  const said = await auditOf(html);
  const lines = [`  \x1b[2m$\x1b[0m npx --no pop-ui audit ${ADDRESS}`, ...said.trimEnd().split('\n')];
  const [width, height] = [Math.ceil((COLUMNS + 2) * STEP), lines.length * LINE + 2 * PAD];
  const words = said.replace(/\x1b\[\d+m/g, '').split('\n').at(2)?.trim() ?? '';
  for (const [name, { ground, line, ink, quiet, place }] of Object.entries(LOOKS))
    writeFileSync(path.join(root, `docs/pictures/${picture}-${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${plain(words)}">
<style>text { font: ${SIZE}px/1 ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace; fill: ${ink}; white-space: pre } .strong { font-weight: 700 } .quiet { fill: ${quiet} } .place { fill: ${place} }</style>
<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="${ground}" stroke="${line}"/>
${lines.map((one, i) => (one.trim() ? `<text x="4" y="${PAD + i * LINE + 13}" xml:space="preserve">${drawn(one)}</text>` : '')).filter(Boolean).join('\n')}
</svg>
`);
  console.log(`Drew ${lines.length} lines into docs/pictures/${picture}-light.svg and ${picture}-dark.svg.`);
}
