// The icons' provenance check, tested on drawings of its own: sets written at run time into a temporary folder
// (Iconify's JSON, as the installed sets are), holding copies of a test mark drawn here, never a third party's.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { run, makerOf } from './icons/check.mjs';
import { shapesOfIcon } from './icons/raster.ts';

/** The test's own mark: a corner with a ring above it, unlike itself turned or mirrored. */
const MARK = 'M3.75 2.75V13.25H12.25M7.25 5.25A2 2 0 1 0 11.25 5.25A2 2 0 1 0 7.25 5.25Z';
const ours = () => new Map([['corner-ring', shapesOfIcon({ line: MARK })]]);
/** A test drawing as an Iconify body. @param {string} d @param {number} [width] @param {string} [extra] @param {string} [transform] */
const stroke = (d, width = 1.5, extra = '', transform = '') =>
  `<g${transform ? ` transform="${transform}"` : ''}><path d="${d}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>${extra}</g>`;

/** Writes sets ({ prefix: { name: body } }) as installed Iconify sets; returns the folder. */
function sets(/** @type {Record<string, Record<string, string>>} */ bySet) {
  const dir = mkdtempSync(join(tmpdir(), 'pu-icon-check-'));
  for (const [prefix, icons] of Object.entries(bySet)) {
    mkdirSync(join(dir, '@iconify-json', prefix), { recursive: true });
    const json = { prefix, width: 16, height: 16, icons: Object.fromEntries(Object.entries(icons).map(([n, body]) => [n, { body }])) };
    writeFileSync(join(dir, '@iconify-json', prefix, 'icons.json'), JSON.stringify(json));
  }
  return dir;
}

/** Runs the check on the test's mark against the sets; the exit code, the lines said and the report. */
async function check(/** @type {Record<string, Record<string, string>>} */ bySet, /** @type {string[]} */ more = []) {
  const dir = sets(bySet);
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

const failing = (/** @type {string} */ text) => text.split('Passed as conventions')[0] ?? '';

test('an exact copy fails', async () => {
  const r = await check({ aa: { copy: stroke(MARK) } });
  assert.equal(r.code, 1);
  assert.match(failing(r.text), /corner-ring\s+within 0\.25 px of one drawing; nearest aa:copy at 0\.00 px/);
});

test('a copy mirrored, or turned by a quarter, fails', async () => {
  const mirrored = await check({ aa: { m: stroke(MARK, 1.5, '', 'matrix(-1 0 0 1 16 0)') } });
  assert.equal(mirrored.code, 1);
  assert.match(mirrored.text, /nearest aa:m at 0\.00 px \(ink 0\.00 px, mirrored\)/);
  const turned = await check({ aa: { t: stroke(MARK, 1.5, '', 'rotate(90 8 8)') } });
  assert.equal(turned.code, 1);
  assert.match(turned.text, /nearest aa:t at 0\.00 px \(ink 0\.00 px, turned (90|270)°\)/);
});

test('a copy with a part added inside its box fails by the second measure', async () => {
  const r = await check({ aa: { dotted: stroke(MARK, 1.5, '<circle cx="5.75" cy="10.5" r="0.75"/>') } });
  assert.equal(r.code, 1);
  assert.match(failing(r.text), /corner-ring\s+nine tenths of its outline on one drawing's/);
});

test('a clearly different drawing passes', async () => {
  const r = await check({ aa: { zigzag: stroke('M2 12L5 4L8 12L11 4L14 12') } });
  assert.equal(r.code, 0);
  assert.match(r.text, /Fail \(drawn again\): none/);
});

// A near twin: the mark drawn with a heavier line, between 0.25 and 0.5 px away (measured, so the band is known).
const TWIN = stroke(MARK, 2);
test('the near twin used below lies between 0.25 and 0.5 px, and alone it fails', async () => {
  const r = await check({ aa: { twin: TWIN } });
  const pair = r.report?.pairs?.[0];
  assert.ok(pair && pair.distance > 0.25 && pair.distance < 0.5, `distance ${pair?.distance}`);
  assert.equal(r.code, 1);
  assert.match(failing(r.text), /near twins from 1 maker, fewer than 3/);
});

test('near twins in three sets of one maker are not a convention', async () => {
  assert.equal(makerOf('token'), makerOf('token-branded'));
  assert.equal(makerOf('material-symbols'), makerOf('material-symbols-light'));
  const r = await check({ 'material-symbols': { a: TWIN }, 'material-symbols-light': { b: TWIN }, ic: { c: TWIN } });
  assert.equal(r.code, 1);
  assert.match(failing(r.text), /near twins from 1 maker, fewer than 3/);
});

test('near twins from three makers are a convention, listed with the nearest drawing', async () => {
  const r = await check({ lucide: { a: TWIN }, tabler: { b: TWIN }, ph: { c: TWIN } });
  assert.equal(r.code, 0);
  assert.match(r.text, /Passed as conventions[^\n]*\n\s+corner-ring\s+nearest \S+ at 0\.\d\d px .*3 near twins from 3 makers/);
});

test('an exact copy fails even with near twins from three makers', async () => {
  const r = await check({ lucide: { a: TWIN }, tabler: { b: TWIN }, ph: { c: stroke(MARK) } });
  assert.equal(r.code, 1);
  assert.match(failing(r.text), /corner-ring\s+within 0\.25 px of one drawing; nearest ph:c at 0\.00 px/);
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

test('a close twin (within 0.25 px, not a copy) fails even from three makers', async () => {
  const close = stroke(MARK, 1.75);
  const alone = await check({ aa: { close } });
  const pair = alone.report?.pairs?.[0];
  assert.ok(pair && pair.distance > 0 && pair.distance <= 0.25, `distance ${pair?.distance}`);
  const r = await check({ lucide: { a: close }, tabler: { b: close }, ph: { c: close } });
  assert.equal(r.code, 1);
  assert.match(failing(r.text), /corner-ring\s+within 0\.25 px of one drawing/);
});
