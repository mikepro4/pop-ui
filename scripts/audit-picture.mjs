// Draws what `pop-ui audit` says of a page into docs/pictures, for the README: its own words, set as text in an SVG, once for a
// light page and once for a dark one.
//
//   node scripts/audit-picture.mjs
//
// The page is the one with a fault of each kind that the audit's own test looks at (src/audit/fixtures/faults.html).
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COLUMNS = 92;
/** What is said of the page is said of this address. */
const ADDRESS = 'http://localhost:3000';

const server = createServer((_, answer) => answer.setHeader('content-type', 'text/html; charset=utf-8').end(readFileSync(path.join(root, 'src/audit/fixtures/faults.html'))));
await new Promise((done) => server.listen(0, '127.0.0.1', () => done(undefined)));
const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
const child = spawn(process.execPath, [path.join(root, 'src/cli.ts'), 'audit', `http://localhost:${port}`, ...process.argv.slice(2)], { env: { ...process.env, FORCE_COLOR: '1', COLUMNS: String(COLUMNS) }, stdio: ['ignore', 'pipe', 'inherit'] });
let said = '';
for await (const part of child.stdout.setEncoding('utf8')) said += part;
server.close();
server.closeAllConnections();
if (!said) process.exit(2);

const lines = [`  \x1b[2m$\x1b[0m npx --no pop-ui audit ${ADDRESS}`, ...said.replaceAll(`http://localhost:${port}`, ADDRESS).trimEnd().split('\n')];
const [STEP, LINE, SIZE, PAD] = [7.8, 19, 13, 20];
const [width, height] = [Math.ceil((COLUMNS + 2) * STEP), lines.length * LINE + 2 * PAD];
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
const words = said.replace(/\x1b\[\d+m/g, '').split('\n').at(2)?.trim() ?? '';
mkdirSync(path.join(root, 'docs/pictures'), { recursive: true });
for (const [name, { ground, line, ink, quiet, place }] of Object.entries(LOOKS))
  writeFileSync(path.join(root, `docs/pictures/audit-${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${plain(words)}">
<style>text { font: ${SIZE}px/1 ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace; fill: ${ink}; white-space: pre } .strong { font-weight: 700 } .quiet { fill: ${quiet} } .place { fill: ${place} }</style>
<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="${ground}" stroke="${line}"/>
${lines.map((one, i) => (one.trim() ? `<text x="4" y="${PAD + i * LINE + 13}" xml:space="preserve">${drawn(one)}</text>` : '')).filter(Boolean).join('\n')}
</svg>
`);
console.log(`Drew ${lines.length} lines into docs/pictures/audit-light.svg and audit-dark.svg.`);
