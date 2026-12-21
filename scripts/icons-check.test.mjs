// The icons' provenance check, tested on drawings of its own: sets written at run time into a temporary folder
// (Iconify's JSON, as the installed sets are), holding copies of a test mark drawn here, never a third party's.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { run, makerOf, SIMPLE } from './icons/check.mjs';
import { shapesOfIcon } from './icons/raster.ts';

/** The test's own mark: a corner with a ring above it, unlike itself turned or mirrored. */
const MARK = 'M3.75 2.75V13.25H12.25M7.25 5.25A2 2 0 1 0 11.25 5.25A2 2 0 1 0 7.25 5.25Z';
const ours = () => new Map([['corner-ring', shapesOfIcon({ line: MARK })]]);
/** A test drawing as an Iconify body. @param {string} d @param {number} [width] @param {string} [extra] @param {string} [transform] */
const stroke = (d, width = 1.5, extra = '', transform = '') =>
  `<g${transform ? ` transform="${transform}"` : ''}><path d="${d}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>${extra}</g>`;

/** Writes sets ({ prefix: { name: body } }) as installed Iconify sets, each with the author `authors` gives it in its
 *  info.json (none when left out); returns the folder. */
function sets(/** @type {Record<string, Record<string, string>>} */ bySet, /** @type {Record<string, string>} */ authors = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'pu-icon-check-'));
  for (const [prefix, icons] of Object.entries(bySet)) {
    mkdirSync(join(dir, '@iconify-json', prefix), { recursive: true });
    const json = { prefix, width: 16, height: 16, icons: Object.fromEntries(Object.entries(icons).map(([n, body]) => [n, { body }])) };
    writeFileSync(join(dir, '@iconify-json', prefix, 'icons.json'), JSON.stringify(json));
    if (authors[prefix]) writeFileSync(join(dir, '@iconify-json', prefix, 'info.json'), JSON.stringify({ prefix, author: { name: authors[prefix] } }));
  }
  return dir;
}

/** Runs the check on the test's mark against the sets; the exit code, the lines said and the report. */
async function check(/** @type {Record<string, Record<string, string>>} */ bySet, /** @type {string[]} */ more = [], /** @type {Record<string, string>} */ authors = {}) {
  const dir = sets(bySet, authors);
  try {
    const lines = /** @type {string[]} */ ([]);
    const json = join(dir, 'report.json');
    const code = await run(['--modules', dir, '--json', json, ...more], (l) => lines.push(l), ours());
    let report = null;
    try {
      report = JSON.parse(readFileSync(json, 'utf8'));
    } catch {
      report = null;
    }
    return { code, text: lines.join('\n'), report };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const failing = (/** @type {string} */ text) => text.split('Passed as universal forms')[0] ?? '';
/** The same drawing in sets of `n` different makers (named a1 … an, no author: each set its own maker). */
const fromMakers = (/** @type {number} */ n, /** @type {string} */ body) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`m${i + 1}`, { d: body }]));
/** The distance the check measures between the test's mark and one drawing. */
async function distanceTo(/** @type {string} */ body) {
  const r = await check({ aa: { d: body } });
  return /** @type {number} */ (r.report?.pairs?.[0]?.distance ?? Infinity);
}

// Three drawings of the test's mark at known distances: a copy, a close twin (the universal band) and a near twin
// (the convention band); each is measured first, so the bands' edges below are tested where they are.
const COPY = stroke(MARK);
const CLOSE = stroke(MARK, 1.75);
const NEAR = stroke(MARK, 2);
/** Just past the universal band's upper edge: the ring a quarter pixel larger about the same centre. */
const EDGE = stroke('M3.75 2.75V13.25H12.25M7 5.25A2.25 2.25 0 1 0 11.5 5.25A2.25 2.25 0 1 0 7 5.25Z');

test('the fixtures lie in their bands: a copy at 0, a close twin over 0.1 and up to 0.25, a near twin over 0.25 and under 0.5', async () => {
  assert.equal(await distanceTo(COPY), 0);
  const close = await distanceTo(CLOSE);
  assert.ok(close > 0.1 && close <= 0.25, `close twin at ${close}`);
  const near = await distanceTo(NEAR);
  assert.ok(near > 0.25 && near < 0.5, `near twin at ${near}`);
  const edge = await distanceTo(EDGE);
  assert.ok(edge > 0.25 && edge <= 0.3, `the twin past the universal band's edge at ${edge}`);
});

test('an exact copy fails, even with twins from six makers', async () => {
  const alone = await check({ aa: { copy: COPY } });
  assert.equal(alone.code, 1);
  assert.match(failing(alone.text), /corner-ring\s+a copy: within 0\.1 px of one drawing; nearest aa:copy at 0\.00 px/);
  const many = await check({ ...fromMakers(5, CLOSE), m6: { d: COPY } });
  assert.equal(many.code, 1);
  assert.match(failing(many.text), /corner-ring\s+a copy/);
});

test('a copy mirrored, or turned by a quarter, fails', async () => {
  const mirrored = await check({ aa: { m: stroke(MARK, 1.5, '', 'matrix(-1 0 0 1 16 0)') } });
  assert.equal(mirrored.code, 1);
  assert.match(mirrored.text, /nearest aa:m at 0\.00 px \(ink 0\.00 px, mirrored\)/);
  const turned = await check({ aa: { t: stroke(MARK, 1.5, '', 'rotate(90 8 8)') } });
  assert.equal(turned.code, 1);
  assert.match(turned.text, /nearest aa:t at 0\.00 px \(ink 0\.00 px, turned (90|270)°\)/);
});

test('a copy with a small part added inside its box fails by the second measure', async () => {
  const r = await check({ aa: { dotted: stroke(MARK, 1.5, '<circle cx="5.75" cy="10.5" r="0.75"/>') } });
  assert.equal(r.code, 1);
  assert.match(failing(r.text), /corner-ring\s+a copy: nine tenths of its outline on one drawing's/);
});

test('the second measure reads nine tenths: a drawing that shares less of its outline is not taken for a copy', async () => {
  // The mark with a bar added that is about a seventh of its outline: more than a tenth, so it is no copy.
  const r = await check({ aa: { barred: stroke(MARK, 1.5, '<path d="M6 10.5H10.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>') } });
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /Fail \(drawn again\): none/);
});

test('a clearly different drawing passes', async () => {
  const r = await check({ aa: { zigzag: stroke('M2 12L5 4L8 12L11 4L14 12') } });
  assert.equal(r.code, 0);
  assert.match(r.text, /Fail \(drawn again\): none/);
});

test('the universal band: a close twin passes with near twins from six makers, and fails with five', async () => {
  const six = await check(fromMakers(6, CLOSE));
  assert.equal(six.code, 0, six.text);
  assert.match(six.text, /Passed as universal forms[^\n]*\n\s+corner-ring\s+nearest \S+ at 0\.\d\d px .*from 6 makers/);
  const five = await check(fromMakers(5, CLOSE));
  assert.equal(five.code, 1);
  assert.match(failing(five.text), /corner-ring\s+universal: near twins from 5 makers, fewer than 6/);
});

test('the universal band ends at 0.25 px: a twin just past it is a convention, passed with three makers where six would be asked', async () => {
  const three = await check(fromMakers(3, EDGE));
  assert.equal(three.code, 0, three.text);
  assert.match(three.text, /Passed as universal forms[^\n]*: none/);
  assert.match(three.text, /Passed as conventions[^\n]*\n\s+corner-ring\s+nearest \S+ at 0\.2\d px .*from 3 makers/);
});

test('the convention band: a near twin passes with near twins from three makers, and fails with two', async () => {
  const three = await check(fromMakers(3, NEAR));
  assert.equal(three.code, 0, three.text);
  assert.match(three.text, /Passed as conventions[^\n]*\n\s+corner-ring\s+nearest \S+ at 0\.\d\d px .*from 3 makers/);
  const two = await check(fromMakers(2, NEAR));
  assert.equal(two.code, 1);
  assert.match(failing(two.text), /corner-ring\s+convention: near twins from 2 makers, fewer than 3/);
});

test('a maker counts once: by the author each set names, and by the families the author does not show', async () => {
  assert.equal(makerOf('material-symbols', 'Google'), makerOf('ic'));
  assert.equal(makerOf('lucide', 'Lucide Contributors'), makerOf('feather', 'Cole Bemis'));
  assert.equal(makerOf('anything', 'Someone'), 'Someone');
  assert.equal(makerOf('anything'), 'anything');
  // Three sets, one author: one maker, so no convention.
  const one = await check(fromMakers(3, NEAR), [], { m1: 'One Author', m2: 'One Author', m3: 'One Author' });
  assert.equal(one.code, 1);
  assert.match(failing(one.text), /near twins from 1 maker, fewer than 3/);
  const family = await check({ 'material-symbols': { a: NEAR }, 'material-symbols-light': { b: NEAR }, ic: { c: NEAR } });
  assert.equal(family.code, 1);
  assert.match(failing(family.text), /near twins from 1 maker, fewer than 3/);
});

test('no set read, or a name that is not one of the drawings: exit 2, nothing passed', async () => {
  const none = await check({});
  assert.equal(none.code, 2);
  assert.match(none.text, /No drawing of another set was read/);
  const unknown = await check({ aa: { zigzag: stroke('M2 12L5 4L8 12') } }, ['--only', 'corner-rnig']);
  assert.equal(unknown.code, 2);
  assert.match(unknown.text, /Not one of POP UI's drawings: corner-rnig/);
  // Run bare in a folder with no sets installed, the script itself exits 2.
  const empty = mkdtempSync(join(tmpdir(), 'pu-icon-check-'));
  try {
    const script = fileURLToPath(new URL('./icons/check.mjs', import.meta.url));
    const bare = spawnSync(process.execPath, [script], { cwd: empty, encoding: 'utf8', timeout: 60_000 });
    assert.equal(bare.status, 2, bare.stderr);
    assert.match(bare.stdout, /Nothing was compared/);
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});

test('SIMPLE holds exactly these marks: adding one shows here, with its reason beside it in the script', () => {
  assert.deepEqual([...SIMPLE].sort(), [
    'arrow-down', 'arrow-left', 'arrow-right', 'arrow-up', 'arrow-up-right', 'check', 'chevron-down', 'chevron-left',
    'chevron-right', 'chevron-up', 'close', 'diamond', 'diamond-filled', 'grip', 'menu', 'minus', 'more', 'pause',
    'play', 'plus', 'rec', 'rec-ring', 'shape', 'stop',
  ]);
});
