// The icons' provenance check: is any of POP UI's icons or shape glyphs, as a shape, a near copy of a drawing in
// another icon set? Every drawing is normalised to one box and compared as ink (raster.ts says how), in all eight
// ways it can be turned and mirrored; a near match is one whose farthest ink lies under 0.5 px of the other's on the
// 16 px grid (measured on a grid of quarter pixels, and a close pair again on eighths). The sets are read from where
// they are installed and never become a dependency of POP UI.
//
//   node scripts/icons/check.mjs [--modules <node_modules>]... [--svg <folder>]... [--module <file.js>]...
//                                [--under 0.5] [--near 1] [--sets 3] [--only <name,name>] [--json <report.json>]
//
//   --modules  a node_modules folder: every Iconify set in it (@iconify-json/*, @iconify/json) is read
//   --svg      a folder of .svg files, read with every folder inside it (a set that ships its files)
//   --module   a JavaScript module whose exports hold drawings as { markup } or { body } or { svg } strings
//   --sets     a mark with near twins in this many independent sets or more is a convention, not a drawing of
//              anybody's (a five-pointed star, a magnifier, an eye): listed apart, it does not fail the check
//   --only     compare only these of POP UI's drawings (a shape glyph is shape:<id>), while one is being redrawn
//
// It prints a summary: the sets compared, every near match, and the closest drawings under --near. It exits 1 when a
// mark that is neither in SIMPLE below nor a convention (--sets) has a near match: that mark is drawn again.

import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ICON_PATHS } from '../../src/icons/paths.ts';
import { SHAPE_GLYPHS } from '../../src/icons/shapes.ts';
import { FINE, ORIENTATIONS, directed, distanceField, orient, rasterize, shapesOf, shapesOfIcon } from './raster.ts';
import { readSvg } from './svg.ts';

/**
 * Marks too plain to be anybody's drawing: a plus, a minus, a chevron, a check, a cross, straight arrows, dots, a
 * circle, a square, a diamond, a triangle. Every icon set draws them the same way because there is one way to draw
 * them. So are the shape glyphs (shape:<id>), which are geometric forms drawn by formula: polygons, stars, petals, a
 * box, an oval. A near match for one of these is listed apart and does not fail the check.
 */
export const SIMPLE = new Set([
  'plus', 'minus', 'close', 'check', 'chevron-up', 'chevron-down', 'chevron-left', 'chevron-right',
  'arrow-up', 'arrow-down', 'arrow-left', 'arrow-right', 'arrow-up-right', 'more', 'grip', 'menu',
  'diamond', 'diamond-filled', 'rec', 'rec-ring', 'stop', 'shape', 'play', 'pause',
]);
const simpleMark = (/** @type {string} */ name) => SIMPLE.has(name) || name.startsWith('shape:');

/** @param {string[]} argv */
function readArgs(argv) {
  /** @type {{ modules: string[], svg: string[], module: string[], under: number, near: number, sets: number, json: string | null, only: string[] }} */
  const out = { modules: [], svg: [], module: [], under: 0.5, near: 1, sets: 3, json: null, only: [] };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1] ?? '';
    if (k === '--modules') out.modules.push(resolve(v));
    else if (k === '--svg') out.svg.push(resolve(v));
    else if (k === '--module') out.module.push(resolve(v));
    else if (k === '--under') out.under = Number(v);
    else if (k === '--near') out.near = Number(v);
    else if (k === '--sets') out.sets = Number(v);
    else if (k === '--json') out.json = resolve(v);
    else if (k === '--only') out.only = v.split(',').filter(Boolean);
    else throw new Error(`unknown argument ${k}`);
    i++;
  }
  if (!out.modules.length && !out.svg.length && !out.module.length) out.modules.push(resolve('node_modules'));
  return out;
}

/**
 * A set of drawings to compare with.
 * @typedef {{ set: string, version: string, licence: string, drawings: { name: string, markup: string }[] }} Source
 */

/** @param {string} dir @returns {Source[]} */
function iconifySets(dir) {
  /** @type {string[]} */
  const files = [];
  const scoped = join(dir, '@iconify-json');
  if (existsSync(scoped)) for (const name of readdirSync(scoped)) files.push(join(scoped, name, 'icons.json'));
  const whole = join(dir, '@iconify', 'json', 'json');
  if (existsSync(whole)) for (const name of readdirSync(whole)) if (name.endsWith('.json')) files.push(join(whole, name));
  /** @type {Source[]} */
  const out = [];
  for (const file of files) {
    if (!existsSync(file)) continue;
    const json = JSON.parse(readFileSync(file, 'utf8'));
    const pkgFile = join(file, '..', 'package.json');
    const pkg = existsSync(pkgFile) ? JSON.parse(readFileSync(pkgFile, 'utf8')) : {};
    const width = json.width ?? 16;
    const height = json.height ?? 16;
    /** @type {{ name: string, markup: string }[]} */
    const drawings = [];
    // Aliases are left out: they turn or mirror an icon of the set, and every comparison already tries all eight ways.
    for (const [name, icon] of Object.entries(json.icons ?? {}))
      drawings.push({ name, markup: `<svg viewBox="${icon.left ?? 0} ${icon.top ?? 0} ${icon.width ?? width} ${icon.height ?? height}">${icon.body}</svg>` });
    out.push({ set: json.prefix ?? basename(file, '.json'), version: pkg.version ?? '', licence: json.info?.license?.title ?? pkg.license ?? '', drawings });
  }
  return out;
}

/** @param {string} dir @returns {Source} */
function svgFolder(dir) {
  /** @type {{ name: string, markup: string }[]} */
  const drawings = [];
  /** @param {string} d */
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith('.svg')) drawings.push({ name: p.slice(dir.length + 1), markup: readFileSync(p, 'utf8') });
    }
  };
  walk(dir);
  return { set: basename(dir), version: '', licence: '', drawings };
}

/** @param {string} file @returns {Promise<Source>} */
async function moduleDrawings(file) {
  const mod = await import(pathToFileURL(file).href);
  /** @type {{ name: string, markup: string }[]} */
  const drawings = [];
  const seen = new Set();
  /** @param {unknown} v @param {string} path */
  const walk = (v, path) => {
    if (!v || typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    const o = /** @type {Record<string, unknown>} */ (v);
    const body = o.markup ?? o.body ?? o.svg;
    if (typeof body === 'string' && body.includes('<')) {
      const box = typeof o.viewBox === 'string' ? o.viewBox : '0 0 24 24';
      drawings.push({ name: path, markup: body.trim().startsWith('<svg') ? body : `<svg viewBox="${box}">${body}</svg>` });
      return;
    }
    const label = typeof o.id === 'string' ? o.id : path;
    for (const [k, w] of Object.entries(o)) walk(w, label ? `${label}.${k}` : k);
  };
  for (const [k, v] of Object.entries(mod)) walk(v, k);
  const pkgFile = [join(file, '..', 'package.json'), join(file, '..', '..', 'package.json')].find(existsSync);
  const pkg = pkgFile ? JSON.parse(readFileSync(pkgFile, 'utf8')) : {};
  return { set: pkg.name ?? basename(file), version: pkg.version ?? '', licence: pkg.license ?? '', drawings };
}

/** POP UI's own drawings: every icon and every shape glyph, each in all eight orientations. */
function ours() {
  /** @type {{ name: string, o: number, shapes: import('./raster.ts').Shape[], raster: NonNullable<ReturnType<typeof rasterize>>, field: Float32Array }[]} */
  const out = [];
  /** @type {[string, import('./raster.ts').Shape[]][]} */
  const all = [
    ...Object.entries(ICON_PATHS).map(([name, paths]) => /** @type {[string, import('./raster.ts').Shape[]]} */ ([name, shapesOfIcon(paths)])),
    // A shape glyph's line is 1.5 px on screen at 16 px: 2.25 on its 24 box.
    ...SHAPE_GLYPHS.map((g) => /** @type {[string, import('./raster.ts').Shape[]]} */ ([`shape:${g.id}`, shapesOf(g.d, { line: 2.25 })])),
  ];
  for (const [name, shapes] of all)
    for (let o = 0; o < ORIENTATIONS.length; o++) {
      const turned = orient(shapes, o);
      const raster = rasterize(turned);
      if (raster) out.push({ name, o, shapes: turned, raster, field: distanceField(raster) });
    }
  return out;
}

async function main() {
  const args = readArgs(process.argv.slice(2));
  const started = Date.now();
  /** @type {Source[]} */
  const sources = [];
  for (const dir of args.modules) sources.push(...iconifySets(dir));
  for (const dir of args.svg) sources.push(svgFolder(dir));
  for (const file of args.module) sources.push(await moduleDrawings(file));
  const mine = ours().filter((m) => !args.only.length || args.only.includes(m.name));
  const names = new Set(mine.map((m) => m.name));

  /** @type {{ ours: string, set: string, name: string, distance: number, orientation: string }[]} */
  const near = [];
  /** The distance of a close pair measured again on the finer grid (an eighth of a pixel).
   *  @param {import('./raster.ts').Shape[]} a @param {import('./raster.ts').Shape[]} b */
  const fine = (a, b) => {
    const ra = rasterize(a, FINE);
    const rb = rasterize(b, FINE);
    if (!ra || !rb) return Infinity;
    return Math.max(directed(ra, distanceField(rb)), directed(rb, distanceField(ra)));
  };
  /** @type {{ set: string, version: string, licence: string, drawings: number, read: number }[]} */
  const table = [];
  const slack = (2 * args.near + 0.5) / 12;
  for (const source of sources) {
    let read = 0;
    for (const d of source.drawings) {
      let raster;
      /** @type {import('./raster.ts').Shape[]} */
      let shapes = [];
      try {
        shapes = readSvg(d.markup);
        raster = rasterize(shapes);
      } catch {
        raster = null;
      }
      if (!raster) continue;
      read++;
      /** @type {Float32Array | null} */
      let field = null;
      for (const m of mine) {
        if (Math.abs(m.raster.aspect - raster.aspect) > slack) continue;
        const one = directed(raster, m.field, args.near);
        if (one > args.near) continue;
        field ??= distanceField(raster);
        const other = directed(m.raster, field, args.near);
        let distance = Math.max(one, other);
        // Under the quarter-pixel grid's own error of the line, measure the pair again on the finer grid.
        if (distance < args.under + 0.25) distance = fine(m.shapes, shapes);
        if (distance <= args.near) near.push({ ours: m.name, set: source.set, name: d.name, distance, orientation: ORIENTATIONS[m.o] ?? '' });
      }
    }
    table.push({ set: source.set, version: source.version, licence: source.licence, drawings: source.drawings.length, read });
  }

  // The closest of each pair (ours, theirs) over the eight orientations.
  /** @type {Map<string, (typeof near)[number]>} */
  const best = new Map();
  for (const n of near) {
    const key = `${n.ours}|${n.set}|${n.name}`;
    const was = best.get(key);
    if (!was || n.distance < was.distance) best.set(key, n);
  }
  const pairs = [...best.values()].sort((a, b) => a.distance - b.distance);
  const under = pairs.filter((p) => p.distance < args.under);
  /** @type {Map<string, Set<string>>} */
  const setsOf = new Map();
  for (const p of under) setsOf.set(p.ours, (setsOf.get(p.ours) ?? new Set()).add(p.set));
  const convention = (/** @type {string} */ name) => (setsOf.get(name)?.size ?? 0) >= args.sets;
  const failing = under.filter((p) => !simpleMark(p.ours) && !convention(p.ours));
  const common = under.filter((p) => !simpleMark(p.ours) && convention(p.ours));
  const simple = under.filter((p) => simpleMark(p.ours));
  const fmt = (/** @type {number} */ n) => n.toLocaleString('en');

  const lines = [];
  lines.push(`POP UI's drawings: ${fmt(names.size)} (${Object.keys(ICON_PATHS).length} icons, ${SHAPE_GLYPHS.length} shape glyphs), each tried in 8 orientations.`);
  lines.push(`Compared with ${table.length} sets, ${fmt(table.reduce((a, t) => a + t.read, 0))} drawings read (${fmt(table.reduce((a, t) => a + t.drawings, 0))} listed), in ${Math.round((Date.now() - started) / 1000)} s:`);
  for (const t of table) lines.push(`  ${t.set.padEnd(28)} ${t.version.padEnd(10)} ${fmt(t.read).padStart(7)}${t.read < t.drawings ? ` of ${fmt(t.drawings)}` : ''}${t.licence ? `  (${t.licence})` : ''}`);
  lines.push('');
  const group = (/** @type {typeof pairs} */ list) => {
    /** @type {Map<string, typeof pairs>} */
    const by = new Map();
    for (const p of list) by.set(p.ours, [...(by.get(p.ours) ?? []), p]);
    return [...by.entries()].map(([name, ps]) => `  ${name.padEnd(22)} ${ps.length} ${ps.length === 1 ? 'drawing' : 'drawings'} in ${setsOf.get(name)?.size ?? 0} ${setsOf.get(name)?.size === 1 ? 'set' : 'sets'}, closest ${ps[0]?.set}:${ps[0]?.name} at ${ps[0]?.distance.toFixed(2)} px (${ps[0]?.orientation})`);
  };
  lines.push(`Near matches under ${args.under} px of a mark not too simple to be anybody's, in fewer than ${args.sets} sets (drawn again): ${failing.length ? '' : 'none'}`);
  lines.push(...group(failing));
  lines.push('');
  lines.push(`Conventions: marks with near twins in ${args.sets} or more independent sets, so the form is everybody's: ${common.length ? '' : 'none'}`);
  lines.push(...group(common));
  lines.push('');
  lines.push(`Near matches under ${args.under} px of the simple marks (a plus, a chevron, a square …), listed apart: ${simple.length ? '' : 'none'}`);
  lines.push(...group(simple));
  lines.push('');
  const closer = pairs.filter((p) => p.distance >= args.under);
  lines.push(`Between ${args.under} and ${args.near} px (not near matches, for the record): ${new Set(closer.map((p) => p.ours)).size} of POP UI's drawings have one or more.`);
  console.log(lines.join('\n'));
  if (args.json) writeFileSync(args.json, JSON.stringify({ table, pairs }, null, 1));
  process.exitCode = failing.length ? 1 : 0;
}

if (import.meta.main) await main();
