// The icons: every one renders with its name, is hidden or named as asked, sits on the drawing standard (whole and
// half pixels, the 1 px margin, the one line width), and no two are the same drawing. The shape glyphs likewise.
// Rendered on the server (react-dom/server), which is also where icons must work.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { gzipSync } from 'node:zlib';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as entry from './index.ts';
import { ICON_NAMES, ICON_PATHS, SHAPE_GLYPHS, SHAPE_GROUPS, ShapeGlyph, shapePath, createIcon, iconMarkup, type IconComponent, type IconName } from './index.ts';
import { axisPieces, bounds, parsePath, polylines } from '../../scripts/icons/path.ts';
import { directed, distanceField, rasterize, shapesOfIcon } from '../../scripts/icons/raster.ts';

const pascal = (n: string) => n.replace(/(^|-)([a-z0-9])/g, (_, __: string, c: string) => c.toUpperCase());
const components = Object.entries(entry).filter(([k]) => /^[A-Z]\w*Icon$/.test(k)) as [string, IconComponent][];
const html = (c: IconComponent, props: Parameters<IconComponent>[0] = {}) => renderToStaticMarkup(createElement(c, props));

test('one component per icon, named after it, and nothing else exported as an icon', () => {
  assert.deepEqual(components.map(([k]) => k).sort(), ICON_NAMES.map((n) => `${pascal(n)}Icon`).sort());
  for (const [k, c] of components) {
    assert.equal(`${pascal(c.iconName)}Icon`, k);
    assert.equal(c.displayName, k);
  }
  assert.deepEqual([...ICON_NAMES].sort(), Object.keys(ICON_PATHS).sort());
  assert.deepEqual([...ICON_NAMES], [...ICON_NAMES].sort(), 'ICON_NAMES is in alphabetical order');
  for (const n of ICON_NAMES) assert.match(n, /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/, n);
});

test('every icon renders on the server: the 16 grid, the line in currentColor, hidden, no style of its own', () => {
  for (const [, c] of components) {
    const out = html(c);
    assert.match(out, /^<svg class="pu-icon" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false" data-pu-icon="[a-z0-9-]+" aria-hidden="true">(<path [^>]+><\/path>)+<\/svg>$/, c.iconName);
    assert.ok(!out.includes('style='), c.iconName);
    for (const size of ['sm', 'md', 'lg'] as const) assert.ok(html(c, { size }).includes(` data-pu-size="${size}"`), `${c.iconName} ${size}`);
  }
});

test('an icon given a label is role img with that name; without one it is hidden', () => {
  const [, plus] = components.find(([k]) => k === 'PlusIcon') ?? [];
  assert.ok(plus);
  const named = html(plus, { label: 'Add a layer' });
  assert.ok(named.includes('role="img"') && named.includes('aria-label="Add a layer"') && !named.includes('aria-hidden'));
  assert.ok(html(plus).includes('aria-hidden="true"') && !html(plus).includes('role='));
  assert.ok(html(plus, { className: 'mine' }).startsWith('<svg class="pu-icon mine"'));
});

test('iconMarkup writes the same svg the component renders', () => {
  for (const name of ICON_NAMES) {
    const c = components.find(([, x]) => x.iconName === name)?.[1];
    assert.ok(c);
    for (const props of [{}, { label: 'A "name" & more', size: 'md' as const, className: 'x' }, { label: `<b>it's</b> & "so"`, className: `a'b<c` }])
      assert.equal(iconMarkup(ICON_PATHS[name], { ...props, name }), html(c, props), name);
  }
});

/** Every path of an icon, with the half width its edges sit at (0 for a fill with no line). */
function partsOf(name: IconName): { d: string; half: number }[] {
  const p = ICON_PATHS[name] as { line?: string; solid?: string; fill?: string };
  return [
    ...(p.line ? [{ d: p.line, half: 0.75 }] : []),
    ...(p.solid ? [{ d: p.solid, half: 0.75 }] : []),
    ...(p.fill ? [{ d: p.fill, half: 0 }] : []),
  ];
}

const onHalf = (v: number) => Math.abs(v * 2 - Math.round(v * 2)) < 1e-6;

test('every straight edge along an axis sits so the edges of its line, or of its fill, fall on half pixels', () => {
  const off: string[] = [];
  for (const name of ICON_NAMES)
    for (const { d, half } of partsOf(name))
      for (const a of axisPieces(parsePath(d)))
        if (!onHalf(a.at - half) || !onHalf(a.at + half)) off.push(`${name}: ${a.axis === 'x' ? 'x' : 'y'} = ${a.at}`);
  assert.deepEqual(off, []);
});

test('every icon keeps the 1 px margin of the 16 grid, line widths included', () => {
  const out: string[] = [];
  for (const name of ICON_NAMES)
    for (const { d, half } of partsOf(name))
      for (const run of polylines(parsePath(d)))
        for (const p of run.points)
          if (p.x - half < 0.98 || p.y - half < 0.98 || p.x + half > 15.02 || p.y + half > 15.02) out.push(`${name} (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`);
  assert.deepEqual([...new Set(out.map((o) => o.split(' ')[0]))], []);
});

test('one line width: no path of the data sets its own stroke width', () => {
  const data = readFileSync(new URL('./paths.ts', import.meta.url), 'utf8');
  assert.ok(!/stroke-?width/i.test(data.replace(/^\/\/.*$/gm, '')));
});

test('no two icons are the same drawing: every pair stands at least 0.5 px apart as shapes', () => {
  const ink = ICON_NAMES.map((name) => {
    const r = rasterize(shapesOfIcon(ICON_PATHS[name]));
    assert.ok(r, name);
    return { name, r, field: distanceField(r) };
  });
  const close: string[] = [];
  for (let i = 0; i < ink.length; i++)
    for (let j = i + 1; j < ink.length; j++) {
      const a = ink[i]!;
      const b = ink[j]!;
      if (Math.max(directed(a.r, b.field, 0.5), directed(b.r, a.field, 0.5)) < 0.5) close.push(`${a.name} ~ ${b.name}`);
    }
  assert.deepEqual(close, []);
  assert.equal(new Set(ICON_NAMES.map((n) => JSON.stringify(ICON_PATHS[n]))).size, ICON_NAMES.length);
});

test('createIcon draws your own mark in the same svg, filled when asked', () => {
  const Beat = createIcon('beat', createElement('path', { d: 'M8 3v10M4 8h8' }));
  assert.equal(Beat.iconName, 'beat');
  assert.equal(Beat.displayName, 'BeatIcon');
  const out = renderToStaticMarkup(createElement(Beat, { size: 'lg' }));
  assert.ok(out.startsWith('<svg class="pu-icon" viewBox="0 0 16 16"') && out.includes('data-pu-size="lg"') && out.includes('<path d="M8 3v10M4 8h8">'));
  const Dot = createIcon('dot', createElement('circle', { cx: 8, cy: 8, r: 2 }), { filled: true });
  assert.ok(renderToStaticMarkup(createElement(Dot)).includes('<g fill="currentColor" stroke="none"><circle'));
});

test('the data, the markup and the shapes import no React; only the components do', () => {
  const dir = new URL('./', import.meta.url);
  const react = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && /from 'react/.test(readFileSync(new URL(f, dir), 'utf8')));
  assert.deepEqual(react.sort(), ['icon.ts', 'shape-glyph.ts']);
  // icons.ts reaches React only through icon.ts; nothing is a client component (icons render on the server).
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts') && !x.endsWith('.test.ts'))) assert.ok(!readFileSync(new URL(f, dir), 'utf8').includes("'use client'"), f);
  // Each component is a call marked pure, so a bundler drops the icons nobody imports.
  const icons = readFileSync(new URL('./icons.ts', dir), 'utf8');
  assert.equal((icons.match(/\/\* @__PURE__ \*\/ drawn\(/g) ?? []).length, ICON_NAMES.length);
});

/* ---------------------------------------------------------------------------------------------- shape glyphs */

test('thirty shape glyphs in five groups, each with a plain name, a unique id and valid path data', () => {
  assert.equal(SHAPE_GLYPHS.length, 30);
  assert.equal(new Set(SHAPE_GLYPHS.map((g) => g.id)).size, 30);
  const count = (id: string) => SHAPE_GLYPHS.filter((g) => g.group === id).length;
  assert.deepEqual(SHAPE_GROUPS.map((g) => [g.id, count(g.id)]), [['basic', 9], ['polygons', 5], ['stars', 8], ['signs', 6], ['lines', 2]]);
  // In their groups' order.
  const order = SHAPE_GROUPS.map((g) => g.id);
  for (let i = 1; i < SHAPE_GLYPHS.length; i++)
    assert.ok(order.indexOf(SHAPE_GLYPHS[i]!.group) >= order.indexOf(SHAPE_GLYPHS[i - 1]!.group));
  for (const g of SHAPE_GLYPHS) {
    assert.match(g.name, /^[A-Z][a-z]+( [a-z]+)*$/, g.id);
    assert.ok(parsePath(shapePath(g.shape)).length > 0, g.id);
  }
});

test('a glyph’s straight sides fall so the edges of its 1.5 px line land on half pixels at 16 px', () => {
  const off: string[] = [];
  for (const g of SHAPE_GLYPHS)
    for (const a of axisPieces(parsePath(shapePath(g.shape)))) {
      const at = (a.at * 16) / 24;
      if (!onHalf(at - 0.75)) off.push(`${g.id}: ${a.axis === 'x' ? 'x' : 'y'} = ${a.at}`);
    }
  assert.deepEqual(off, []);
});

test('ShapeGlyph draws each glyph on its 24 box with a line that does not scale, hidden unless named', () => {
  for (const g of SHAPE_GLYPHS) {
    const out = renderToStaticMarkup(createElement(ShapeGlyph, { id: g.id }));
    assert.ok(out.startsWith('<svg class="pu-icon pu-shape" viewBox="0 0 24 24" width="16" height="16"'), g.id);
    assert.ok(out.includes(`<path d="${shapePath(g.shape)}" vector-effect="non-scaling-stroke">`), g.id);
    assert.ok(out.includes('aria-hidden="true"'), g.id);
  }
  const named = renderToStaticMarkup(createElement(ShapeGlyph, { id: 'star6', label: 'Six points', size: 'sm' }));
  assert.ok(named.includes('role="img"') && named.includes('aria-label="Six points"') && named.includes('data-pu-size="sm"'));
});

/* ---------------------------------------------------------------------------------------------- the drawings */

test('the 154 marks the set names, the timeline marker among them', () => {
  assert.equal(ICON_NAMES.length, 154);
  assert.ok(ICON_NAMES.includes('marker'));
});

test('every fill with no line sits on whole pixels, crisp at 1x and 2x', () => {
  const off: string[] = [];
  for (const name of ICON_NAMES) {
    const d = ICON_PATHS[name].fill;
    if (d) for (const a of axisPieces(parsePath(d))) if (!Number.isInteger(a.at)) off.push(`${name}: ${a.axis} = ${a.at}`);
  }
  assert.deepEqual(off, []);
});

test('the status marks and the transport marks share one centre each', () => {
  const centre = (name: IconName) => {
    const b = bounds(parsePath(Object.values(ICON_PATHS[name]).join('')));
    return [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
  };
  for (const name of ['danger', 'info', 'success', 'warning'] as const) assert.equal(centre(name)[0], 7.75, name);
  for (const name of ['play', 'pause', 'stop', 'rec'] as const) assert.equal(centre(name)[1], 8, name);
});

test('every drawing as it was signed off: a path changed by accident fails here (the snapshot is updated by hand)', () => {
  const snapshot = JSON.parse(readFileSync(new URL('./drawings.snapshot.json', import.meta.url), 'utf8')) as {
    icons: Record<string, Record<string, string>>;
    glyphs: Record<string, string>;
  };
  const changed = [
    ...ICON_NAMES.filter((n) => JSON.stringify(ICON_PATHS[n]) !== JSON.stringify(snapshot.icons[n])),
    ...Object.keys(snapshot.icons).filter((n) => !(n in ICON_PATHS)),
    ...SHAPE_GLYPHS.filter((g) => shapePath(g.shape) !== snapshot.glyphs[g.id]).map((g) => `shape:${g.id}`),
  ];
  assert.deepEqual(changed, []);
});

test('shapePath: the glyphs are their formulas; a star 5 at 0.4 has ten points at the right radii; any box', () => {
  const star = SHAPE_GLYPHS.find((g) => g.id === 'star')!;
  const run = polylines(parsePath(shapePath(star.shape)))[0]!.points;
  // The run ends where it began (its closing side): the ten points are the others.
  assert.ok(run.length === 11 && run[10]!.x === run[0]!.x && run[10]!.y === run[0]!.y);
  const points = run.slice(0, 10);
  const top = points[0]!;
  const centre = { x: top.x, y: top.y + 9.5 };
  points.forEach((p, i) => assert.ok(Math.abs(Math.hypot(p.x - centre.x, p.y - centre.y) - (i % 2 ? 3.8 : 9.5)) < 0.01, `point ${i}`));
  assert.equal(shapePath(star.shape, { x: 0, y: 0, w: 24, h: 24 }), shapePath(star.shape));
  // In another box the outline is the formula's, scaled: every number of the star in a 240 box is ten times its own.
  const big = polylines(parsePath(shapePath(star.shape, { x: 0, y: 0, w: 240, h: 240 })))[0]!.points.slice(0, 10);
  big.forEach((p, i) => assert.ok(Math.abs(p.x - points[i]!.x * 10) < 0.02 && Math.abs(p.y - points[i]!.y * 10) < 0.02, `point ${i}`));
  const moved = polylines(parsePath(shapePath({ form: 'polygon', sides: 4 }, { x: 100, y: 50, w: 48, h: 24 })))[0]!.points.slice(0, 4);
  assert.deepEqual(moved.map((p) => [p.x, p.y]), [[124, 52.5], [143, 62], [124, 71.5], [105, 62]]);
});

test('iconMarkup escapes <, \', " and & as React does, and refuses a size it does not know', () => {
  const out = iconMarkup(ICON_PATHS.plus, { label: `<a href='x'>"&"</a>` });
  assert.ok(out.includes('aria-label="&lt;a href=&#x27;x&#x27;&gt;&quot;&amp;&quot;&lt;/a&gt;"'), out);
  for (const size of ['xl', '"><script>', ''] as const) assert.throws(() => iconMarkup(ICON_PATHS.plus, { size: size as 'sm' }), TypeError, size);
});

test('one icon carries little: its code, types and comments taken away, gzips under 740 bytes', () => {
  // The repository has no bundler, so this reads the code one icon pulls in (the shared factory, its paths, its
  // export) with Node's own type stripping, unminified. Minified by a bundler the same icon is 467 bytes gzip,
  // measured with esbuild when this was written. The test keeps it from growing.
  const strip = (t: string) =>
    stripTypeScriptTypes(t).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/^import type .*$/gm, '').replace(/\n\s*\n/g, '\n').replace(/^\s+/gm, '');
  const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const one = [
    strip(read('./icon.ts')),
    read('./paths.ts').match(/^export const plusPaths.*$/m)?.[0]?.replace(': IconPaths', '') ?? '',
    read('./icons.ts').match(/^export const PlusIcon.*$/m)?.[0]?.replace(': IconComponent', '') ?? '',
  ].join('\n');
  const bytes = gzipSync(one, { level: 9 }).length;
  assert.ok(bytes < 740, `${bytes} bytes`);
});
