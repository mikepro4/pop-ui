// The icons' provenance check: is any of POP UI's icons or shape glyphs, as a shape, a near copy of a drawing in
// another icon set? Every drawing is normalised to one box (its larger side 12 px on the 16 grid) and compared as ink
// (raster.ts says how), in all eight ways it can be turned and mirrored. Two measures:
//
//   distance   the Hausdorff distance between the two inks: the farthest any ink of either lies from the other's
//              (on a grid of quarter pixels; a close pair is measured again on eighths).
//   ink        the distance within which nine tenths of the edge of each drawing's ink lies from the other's (on
//              eighths of a pixel). Under 0.1 px, nine tenths of the two outlines coincide: a copy with a small part
//              added, moved or taken away (a dot, a tick) inside the drawing's box, which the farthest ink alone
//              does not see.
//
// The rules, on the 16 grid, by the distance to a mark's nearest drawing in any set (BANDS below):
//
//   band         distance to the nearest drawing      passes when
//   copy         0.1 px or less, or the outline       never: an actual copy fails, whatever else matches
//                measure under 0.1 px
//   universal    over 0.1 and up to 0.25 px           near twins (under 0.5 px) come from six makers or more: a
//                                                     form every set draws alike (a magnifier, a globe, a heart)
//   convention   over 0.25 and under 0.5 px           near twins come from three makers or more
//   own          0.5 px or more                       always
//
// A maker's several sets count once: each set's maker is the author its info.json names, joined by FAMILIES below
// where that author does not show a family. Every mark passed as universal or as a convention is listed with its
// nearest drawing, the distance and the makers, so a person can read the lists. The simple marks (SIMPLE below: a
// plus, a chevron, a check, a square, the geometric shape glyphs) are listed apart and do not fail: there is one
// way to draw them. A mark that fails is drawn again.
//
// Known limits: both measures compare the drawings after each is fitted to one box, so they do not see a copy that
// is turned by a few degrees, squashed, given a part outside its box, or with a part taken away that sets its box
// (the fit moves everything), and a line thickened or thinned shifts every edge. The check is one net; a person
// looking at the marks beside the sets' nearest drawings is the other.
//
//   node scripts/icons/check.mjs [--modules <node_modules>]... [--svg <folder>]... [--module <file.js>]...
//                                [--copy 0.1] [--universal 0.25] [--under 0.5] [--ink 0.1] [--universal-makers 6]
//                                [--makers 3] [--near 1] [--only <name,name>]
//                                [--json <report.json>]
//
//   --modules  a node_modules folder: every Iconify set in it (@iconify-json/*, @iconify/json) is read
//   --svg      a folder of .svg files, read with every folder inside it (a set that ships its files)
//   --module   a JavaScript module whose exports hold drawings as { markup } or { body } or { svg } strings
//   --only     compare only these of POP UI's drawings (a shape glyph is shape:<id>)
//
// It exits 0 when no mark fails, 1 when one does, and 2 when it cannot judge: no drawing of any set was read, or a
// name given to --only is not one of POP UI's drawings.

import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ICON_PATHS } from '../../src/icons/paths.ts';
import { SHAPE_GLYPHS, shapePath } from '../../src/icons/shapes.ts';
import { FINE, ORIENTATIONS, directed, distanceField, edgeOf, mostlyWithin, orient, quantile, rasterize, shapesOf, shapesOfIcon } from './raster.ts';
import { readSvg } from './svg.ts';

/**
 * Marks too plain to be anybody's drawing: a plus, a minus, a chevron, a check, a cross, straight arrows, dots, a
 * circle, a square, a diamond, the play, pause and stop of a transport. Every icon set draws them the same way
 * because there is one way to draw them. So are the shape glyphs (shape:<id>), which are geometric forms drawn by
 * formula: polygons, stars, petals, a box, an oval. A near match for one of these is listed apart and does not fail
 * the check. A test holds this list as it is, so a name added shows in review.
 */
export const SIMPLE = new Set([
  'plus', 'minus', 'close', 'check', 'chevron-up', 'chevron-down', 'chevron-left', 'chevron-right',
  'arrow-up', 'arrow-down', 'arrow-left', 'arrow-right', 'arrow-up-right', 'more', 'grip', 'menu',
  'diamond', 'diamond-filled', 'rec', 'rec-ring', 'stop', 'shape', 'play', 'pause',
]);
const simpleMark = (/** @type {string} */ name) => SIMPLE.has(name) || name.startsWith('shape:');

/**
 * The bands, nearest first: the farthest distance (px on the 16 grid) each takes, and how many makers a mark in it
 * needs near twins from to pass (Infinity: it never passes).
 */
export const BANDS = [
  { band: 'copy', upTo: 0.1, makers: Infinity },
  { band: 'universal', upTo: 0.25, makers: 6 },
  { band: 'convention', upTo: 0.5, makers: 3 },
];

/**
 * Families an author's name does not show: one maker's sets under several names. A prefix ending in * stands for
 * every set whose prefix begins so. Every other set's maker is the author its info.json names (or, with none named,
 * the set itself).
 * @type {readonly (readonly [string, readonly string[]])[]}
 */
export const FAMILIES = [
  ['Google', ['material-symbols*', 'material-icon-theme', 'ic']],
  ['Lucide and Feather', ['lucide*', 'feather', 'fe']],
];

/** The maker of a set, by its family or else by its author. @param {string} set @param {string} [author] */
export function makerOf(set, author) {
  for (const [maker, prefixes] of FAMILIES)
    for (const p of prefixes) if (p.endsWith('*') ? set.startsWith(p.slice(0, -1)) : set === p) return maker;
  return author?.trim() || set;
}

/** @param {string[]} argv */
function readArgs(argv) {
  /** @type {{ modules: string[], svg: string[], module: string[], copy: number, universal: number, under: number, ink: number, near: number, universalMakers: number, makers: number, json: string | null, only: string[] }} */
  const out = { modules: [], svg: [], module: [], copy: BANDS[0]?.upTo ?? 0.1, universal: BANDS[1]?.upTo ?? 0.25, under: BANDS[2]?.upTo ?? 0.5, ink: 0.1, near: 1, universalMakers: BANDS[1]?.makers ?? 6, makers: BANDS[2]?.makers ?? 3, json: null, only: [] };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1] ?? '';
    if (k === '--modules') out.modules.push(resolve(v));
    else if (k === '--svg') out.svg.push(resolve(v));
    else if (k === '--module') out.module.push(resolve(v));
    else if (k === '--under') out.under = Number(v);
    else if (k === '--copy') out.copy = Number(v);
    else if (k === '--universal') out.universal = Number(v);
    else if (k === '--universal-makers') out.universalMakers = Number(v);
    else if (k === '--ink') out.ink = Number(v);
    else if (k === '--near') out.near = Number(v);
    else if (k === '--makers') out.makers = Number(v);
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
 * @typedef {{ set: string, author?: string, version: string, licence: string, drawings: { name: string, markup: string }[] }} Source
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
    const infoFile = join(file, '..', 'info.json');
    const info = json.info ?? (existsSync(infoFile) ? JSON.parse(readFileSync(infoFile, 'utf8')) : {});
    out.push({ set: json.prefix ?? basename(file, '.json'), author: info.author?.name, version: pkg.version ?? '', licence: info.license?.title ?? pkg.license ?? '', drawings });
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


/** Every one of POP UI's drawings by name: the icons, and the shape glyphs as shape:<id>.
 *  @returns {Map<string, import('./raster.ts').Shape[]>} */
export function ourDrawings() {
  /** @type {Map<string, import('./raster.ts').Shape[]>} */
  const all = new Map();
  for (const [name, paths] of Object.entries(ICON_PATHS)) all.set(name, shapesOfIcon(paths));
  // A shape glyph's line is 1.5 px on screen at 16 px: 2.25 on its 24 box.
  for (const g of SHAPE_GLYPHS) all.set(`shape:${g.id}`, shapesOf(shapePath(g.shape), { line: 2.25 }));
  return all;
}

/** The chosen drawings, each in all eight orientations.
 *  @param {Map<string, import('./raster.ts').Shape[]>} all @param {string[]} names */
function orientations(all, names) {
  /** @type {{ name: string, o: number, shapes: import('./raster.ts').Shape[], raster: NonNullable<ReturnType<typeof rasterize>>, field: Float32Array, fine?: Fine }[]} */
  const out = [];
  for (const name of names)
    for (let o = 0; o < ORIENTATIONS.length; o++) {
      const turned = orient(all.get(name) ?? [], o);
      const raster = rasterize(turned);
      if (raster) out.push({ name, o, shapes: turned, raster, field: distanceField(raster) });
    }
  return out;
}

/**
 * A drawing on the grid of eighths, worked out once: its ink, its outline and their distance fields.
 * @typedef {{ raster: NonNullable<ReturnType<typeof rasterize>>, field: Float32Array, edge: NonNullable<ReturnType<typeof rasterize>>, edgeField: Float32Array } | null} Fine
 */
/** @param {import('./raster.ts').Shape[]} shapes @returns {Fine} */
function fineOf(shapes) {
  const raster = rasterize(shapes, FINE);
  if (!raster) return null;
  const edge = edgeOf(raster);
  return { raster, field: distanceField(raster), edge, edgeField: distanceField(edge) };
}

/** Both measures of a pair on the grid of eighths. @param {Fine} a @param {Fine} b */
function measure(a, b) {
  if (!a || !b) return { distance: Infinity, ink: Infinity };
  return {
    distance: Math.max(directed(a.raster, b.field), directed(b.raster, a.field)),
    ink: Math.max(quantile(a.edge, b.edgeField, INK_SHARE), quantile(b.edge, a.edgeField, INK_SHARE)),
  };
}
/** The share of each drawing's ink the second measure reads. */
const INK_SHARE = 0.9;

/**
 * Runs the check and says what it found. Returns the exit code: 0 no mark fails, 1 a mark fails, 2 it cannot judge.
 * `drawings` stands in for POP UI's own (a drawing being tried, or a test's).
 * @param {string[]} argv @param {(line: string) => void} [say] @param {Map<string, import('./raster.ts').Shape[]>} [drawings]
 */
export async function run(argv, say = console.log, drawings = ourDrawings()) {
  const args = readArgs(argv);
  const started = Date.now();
  /** @type {Source[]} */
  const sources = [];
  for (const dir of args.modules) if (existsSync(dir)) sources.push(...iconifySets(dir));
  for (const dir of args.svg) if (existsSync(dir)) sources.push(svgFolder(dir));
  for (const file of args.module) sources.push(await moduleDrawings(file));
  const all = drawings;
  const unknown = args.only.filter((n) => !all.has(n));
  if (unknown.length) {
    say(`Not one of POP UI's drawings: ${unknown.join(', ')}. Nothing was compared.`);
    return 2;
  }
  const names = args.only.length ? args.only : [...all.keys()];
  const mine = orientations(all, names);

  /** @type {{ ours: string, set: string, maker: string, name: string, distance: number, ink: number, orientation: string }[]} */
  const found = [];
  /** @type {{ set: string, maker: string, version: string, licence: string, drawings: number, read: number }[]} */
  const table = [];
  const slack = (2 * args.near + 0.5) / 12;
  for (const source of sources) {
    let read = 0;
    const maker = makerOf(source.set, source.author);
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
      /** @type {Fine | undefined} */
      let theirs;
      for (const m of mine) {
        if (Math.abs(m.raster.aspect - raster.aspect) > slack) continue;
        const one = directed(raster, m.field, args.near);
        // Most of the ink in place (within two cells), though some lies far: measured on the finer grid.
        const mostly = (/** @type {Float32Array} */ f) => mostlyWithin(raster, m.field, 0.5, INK_SHARE) && mostlyWithin(m.raster, f, 0.5, INK_SHARE);
        // A copy with a small part changed has about as much ink: only then is the second measure worth taking.
        const alike = Math.abs(raster.ink.length - m.raster.ink.length) <= 0.2 * m.raster.ink.length;
        if (one > args.near && !(alike && mostlyWithin(raster, m.field, 0.5, INK_SHARE))) continue;
        field ??= distanceField(raster);
        const coarse = one > args.near ? Infinity : Math.max(one, directed(m.raster, field, args.near));
        const inked = alike && mostly(field);
        if (coarse > args.near && !inked) continue;
        let distance = coarse;
        let ink = Infinity;
        if (inked || distance < args.under + 0.25) {
          m.fine ??= fineOf(m.shapes);
          theirs ??= fineOf(shapes);
          const fine = measure(m.fine, theirs);
          distance = fine.distance;
          if (inked) ink = fine.ink;
        }
        if (distance <= args.near || ink < args.ink)
          found.push({ ours: m.name, set: source.set, maker, name: d.name, distance, ink, orientation: ORIENTATIONS[m.o] ?? '' });
      }
    }
    table.push({ set: source.set, maker, version: source.version, licence: source.licence, drawings: source.drawings.length, read });
  }
  const readAll = table.reduce((a, t) => a + t.read, 0);
  if (!readAll) {
    say(`No drawing of another set was read (looked in ${[...args.modules, ...args.svg, ...args.module].join(', ')}). Nothing was compared.`);
    return 2;
  }

  // Each pair (ours, theirs) at its closest over the eight orientations, by each measure.
  /** @type {Map<string, (typeof found)[number]>} */
  const best = new Map();
  for (const n of found) {
    const key = `${n.ours}|${n.set}|${n.name}`;
    const was = best.get(key);
    if (!was) best.set(key, { ...n });
    else {
      if (n.distance < was.distance) Object.assign(was, { distance: n.distance, orientation: n.orientation });
      was.ink = Math.min(was.ink, n.ink);
    }
  }
  const pairs = [...best.values()].sort((a, b) => a.distance - b.distance);
  const some = (/** @type {number} */ n) => `${n} ${n === 1 ? 'maker' : 'makers'}`;
  /** @type {{ name: string, verdict: 'fails' | 'universal' | 'convention' | 'simple', band: string, why: string, nearest: (typeof pairs)[number], makers: string[], twins: number }[]} */
  const verdicts = [];
  for (const name of names) {
    const own = pairs.filter((p) => p.ours === name);
    const copies = own.filter((p) => p.distance <= args.copy || p.ink < args.ink);
    const under = own.filter((p) => p.distance < args.under);
    if (!copies.length && !under.length) continue;
    const makers = [...new Set(under.map((p) => p.maker))].sort();
    const byDistance = [...copies, ...under].sort((a, b) => a.distance - b.distance)[0];
    const byInk = copies.filter((p) => p.distance > args.copy).sort((a, b) => a.ink - b.ink)[0];
    const close = copies.some((p) => p.distance <= args.copy);
    const nearest = copies.length && !close && byInk ? byInk : byDistance;
    if (!nearest) continue;
    const twins = new Set([...copies, ...under].map((p) => `${p.set}:${p.name}`)).size;
    const d = byDistance?.distance ?? Infinity;
    const band = copies.length ? 'copy' : d <= args.universal ? 'universal' : 'convention';
    const need = band === 'universal' ? args.universalMakers : args.makers;
    if (simpleMark(name)) verdicts.push({ name, verdict: 'simple', band, why: '', nearest, makers, twins });
    else if (band === 'copy')
      verdicts.push({ name, verdict: 'fails', band, why: close ? `a copy: within ${args.copy} px of one drawing` : `a copy: nine tenths of its outline on one drawing's (ink under ${args.ink} px)`, nearest, makers, twins });
    else if (makers.length >= need) verdicts.push({ name, verdict: band === 'universal' ? 'universal' : 'convention', band, why: '', nearest, makers, twins });
    else verdicts.push({ name, verdict: 'fails', band, why: `${band}: near twins from ${some(makers.length)}, fewer than ${need}`, nearest, makers, twins });
  }
  const fmt = (/** @type {number} */ n) => n.toLocaleString('en');
  const px = (/** @type {number} */ n) => (Number.isFinite(n) ? `${n.toFixed(2)} px` : '-');
  const near = (/** @type {(typeof pairs)[number]} */ p) => `${p.set}:${p.name} at ${px(p.distance)} (ink ${px(p.ink)}, ${p.orientation})`;
  const of = (/** @type {string} */ v) => verdicts.filter((x) => x.verdict === v);

  say(`Drawings compared: ${fmt(names.length)} of ${fmt(all.size)}, each tried in 8 orientations.`);
  say(`Compared with ${table.length} sets from ${new Set(table.map((t) => t.maker)).size} makers (each set's author, families joined), ${fmt(readAll)} drawings read (${fmt(table.reduce((a, t) => a + t.drawings, 0))} listed), in ${Math.round((Date.now() - started) / 1000)} s:`);
  for (const t of table) say(`  ${t.set.padEnd(24)} ${t.maker.padEnd(24)} ${t.version.padEnd(9)} ${fmt(t.read).padStart(7)}${t.read < t.drawings ? ` of ${fmt(t.drawings)}` : ''}${t.licence ? `  (${t.licence})` : ''}`);
  say('');
  say(`Fail (drawn again): ${of('fails').length ? '' : 'none'}`);
  for (const v of of('fails')) say(`  ${v.name.padEnd(20)} ${v.why}; nearest ${near(v.nearest)}`);
  say('');
  say(`Passed as universal forms (nearest over ${args.copy} and up to ${args.universal} px, near twins from ${args.universalMakers} or more makers): ${of('universal').length ? '' : 'none'}`);
  for (const v of of('universal')) say(`  ${v.name.padEnd(20)} nearest ${near(v.nearest)}; ${v.twins} near twins from ${some(v.makers.length)} (${v.makers.join(', ')})`);
  say('');
  say(`Passed as conventions (nearest over ${args.universal} and under ${args.under} px, near twins from ${args.makers} or more makers): ${of('convention').length ? '' : 'none'}`);
  for (const v of of('convention')) say(`  ${v.name.padEnd(20)} nearest ${near(v.nearest)}; ${v.twins} near twins from ${some(v.makers.length)} (${v.makers.join(', ')})`);
  say('');
  say(`Simple marks with near twins, listed apart: ${of('simple').length ? '' : 'none'}`);
  for (const v of of('simple')) say(`  ${v.name.padEnd(20)} nearest ${near(v.nearest)}; ${v.twins} near ${v.twins === 1 ? 'twin' : 'twins'} from ${some(v.makers.length)}`);
  say('');
  const record = new Set(pairs.filter((p) => p.distance >= args.under).map((p) => p.ours));
  say(`Between ${args.under} and ${args.near} px (not near matches, for the record): ${record.size} of the drawings compared have one or more.`);
  if (args.json) writeFileSync(args.json, JSON.stringify({ table, pairs, verdicts }, null, 1));
  return of('fails').length ? 1 : 0;
}

if (import.meta.main) process.exitCode = await run(process.argv.slice(2));
