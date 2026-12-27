// The styles, read as text and checked: the layers, the three tiers, the scopes and themes each complete, every
// var() set somewhere, every ink's contrast in both themes and all three scopes, the scrollbar rules' traps, and
// tokens.ts in step with the stylesheets. No browser: the CSS is read by scripts/styles/css.ts and its colours
// worked out by scripts/styles/colour.ts.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { iconVars, lookVars } from '../looks/look-css.ts';
import { PLAIN_LOOKS } from '../looks/plain-looks.ts';
import {
  SHEETS,
  STYLES_DIR,
  declared,
  loadIndex,
  loadSheets,
  props,
  readRanges,
  readThroughVar,
  selectors,
  type Block,
} from '../../scripts/styles/css.ts';
import { PRELUDE, SCOPES, THEMES, arithmetic, blockOf, colourOf, context, fills, measure, resolve, type Scope } from '../../scripts/styles/contrast.ts';
import { contrast, parseColour, over } from '../../scripts/styles/colour.ts';
import { TOKENS_FILE, tokensSource } from '../../scripts/styles/tokens.ts';
import { INTERNAL, RANGES, TOKENS } from './tokens.ts';
import { isInternal } from '../../scripts/styles/tokens.ts';

const sheets = loadSheets();
const all = sheets.flatMap((s) => s.blocks);
const sheet = (name: string) => {
  const s = sheets.find((x) => x.file === name);
  if (!s) throw new Error(name);
  return s;
};
const under = (b: Block, prelude: string) => b.path.slice(0, -1).includes(prelude);

/** Custom properties a component sets for its own context and that are only ever read with a fallback. */
const CONTEXTUAL = new Set(['--pu-kind', '--pu-cursor-now', '--pu-keeps-x', '--pu-keeps-y']);

/** Tokens deliberately left for components to declare (none yet: each part adds its own tier-3 values). */
// Written by the parts themselves, on their own elements: the place a layer holds on the layer stack; a look's own values.
const LEFT_TO_COMPONENTS = new Set<string>(['--pu-layer', ...PLAIN_LOOKS.flatMap(({ look }) => [...Object.keys(lookVars(look)), ...Object.keys(look.icon ? iconVars(look.icon) : {})])]);

test('index.css orders the four layers inside pop-ui and imports every sheet in that order', () => {
  const index = loadIndex();
  const layerStatements = index.statements.filter((s) => s.text.startsWith('@layer'));
  assert.deepEqual(
    layerStatements.map((s) => s.text),
    ['@layer reset, theme, base, pop-ui', '@layer pop-ui.reset, pop-ui.tokens, pop-ui.base, pop-ui.components'],
  );
  const imports = index.statements.filter((s) => s.text.startsWith('@import')).map((s) => s.text);
  assert.deepEqual(imports, SHEETS.map((f) => `@import "./${f}"`));
  const text = readFileSync(STYLES_DIR + 'index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(text.indexOf('@layer') < text.indexOf('@import'), 'the layer order stands before the imports');
});

test('everything sits in one of pop-ui’s four layers', () => {
  const layers = new Set(['@layer pop-ui.reset', '@layer pop-ui.tokens', '@layer pop-ui.base', '@layer pop-ui.components']);
  for (const b of all) assert.ok(layers.has(b.path[0] ?? ''), `${b.file}: ${b.path.join(' > ')} is outside the layers`);
  for (const b of [...sheet('tokens.css').blocks, ...sheet('scopes.css').blocks]) assert.equal(b.path[0], '@layer pop-ui.tokens');
  for (const b of sheet('scrollbars.css').blocks) assert.equal(b.path[0], '@layer pop-ui.base');
});

test('every custom property is prefixed --pu-', () => {
  for (const name of declared(sheets)) assert.match(name, /^--pu-[a-z0-9-]+$/, name);
  for (const name of readThroughVar(sheets).keys()) assert.match(name, /^--pu-/, name);
});

test('every token read through var() is set somewhere', () => {
  const set = declared(sheets);
  const missing = [...readThroughVar(sheets).keys()].filter((n) => !set.has(n) && !LEFT_TO_COMPONENTS.has(n));
  assert.deepEqual(missing, []);
});

test('the tokens live in tokens.css and scopes.css; what base.css sets is contextual and read with a fallback', () => {
  const inTokens = declared([sheet('tokens.css'), sheet('scopes.css')]);
  const elsewhere = [...declared([sheet('base.css'), sheet('scrollbars.css')])].filter((n) => !inTokens.has(n));
  assert.deepEqual(elsewhere.sort(), [...CONTEXTUAL].sort());
  for (const s of sheets)
    for (const b of s.blocks)
      for (const d of b.decls)
        for (const m of d.value.matchAll(/var\(\s*(--[\w-]+)\s*([,)])/g))
          if (CONTEXTUAL.has(m[1] ?? '')) assert.equal(m[2], ',', `${s.file}: ${m[1]} is read without a fallback in ${b.prelude}`);
});

test('raw values are read only by the roles in tokens.css, never by a scope or the base', () => {
  for (const s of sheets)
    for (const b of s.blocks)
      for (const d of b.decls)
        if (/var\(\s*--pu-raw-/.test(d.value)) {
          assert.equal(s.file, 'tokens.css', `${s.file} reads ${d.value}`);
          assert.ok(d.prop.startsWith('--pu-'), `${d.prop} reads a raw value directly`);
        }
});

test('every density scope sets the same tokens, and the coarse pointer’s block is the touch block exactly', () => {
  const scope = (p: string, under: string[] = []) => props(blockOf(sheets, p, under));
  const compact = scope(PRELUDE.compact);
  const comfortable = scope(PRELUDE.comfortable);
  const touch = scope(PRELUDE.touch);
  const coarse = scope(PRELUDE.coarse, ['@media (pointer: coarse)']);
  const names = (m: Map<string, string>) => [...m.keys()].sort();
  assert.deepEqual(names(comfortable), names(compact));
  assert.deepEqual(names(touch), names(compact));
  assert.deepEqual([...coarse.entries()], [...touch.entries()]);
  // The sizes every component may read, set by every scope.
  for (const n of [
    '--pu-control-sm', '--pu-control-md', '--pu-control-lg', '--pu-target', '--pu-row', '--pu-gap', '--pu-edge',
    '--pu-type', '--pu-type-sm', '--pu-type-title', '--pu-type-field', '--pu-type-big',
    '--pu-icon-sm', '--pu-icon-md', '--pu-icon-lg', '--pu-handle-hit', '--pu-scrollbar',
  ])
    assert.ok(compact.has(n), `${n} is not set by the scopes`);
  // The measured compact language: 24 px controls, 12 px type, 7 px corners; 44 px targets under a finger.
  assert.equal(compact.get('--pu-control-sm'), '24px');
  assert.equal(compact.get('--pu-type'), '12px');
  assert.equal(compact.get('--pu-scope-radius-control'), '7px');
  assert.equal(touch.get('--pu-target'), '44px');
  assert.equal(touch.get('--pu-type-field'), '16px');
});

test('in the touch scope what is typed is 16 px where a finger is, and as large as the other text where none is', () => {
  const touch = props(blockOf(sheets, PRELUDE.touch));
  const desk = props(blockOf(sheets, PRELUDE.touch, ['@media not all and (any-pointer: coarse)']));
  const [field, message] = ['--pu-type-field', '--pu-composer-type'].map((name) => [touch.get(name), desk.get(name)]);
  assert.deepEqual([field, message, desk.size], [['16px', touch.get('--pu-type')], ['16px', touch.get('--pu-type')], 2]);
});

test('the roles a scope and a theme make together are worked out wherever either is declared', () => {
  const derived = blockOf(sheets, PRELUDE.derived);
  assert.deepEqual(selectors(derived.prelude), [':root', '[data-theme]', '.dark', '[data-density]']);
  // Nothing a scope or a theme sets directly is also set here, so neither can shadow the other.
  const own = new Set(props(derived).keys());
  for (const p of [PRELUDE.dark, PRELUDE.light, PRELUDE.compact, PRELUDE.comfortable, PRELUDE.touch])
    for (const n of props(blockOf(sheets, p)).keys()) assert.ok(!own.has(n), `${n} is set both by ${p} and by the derived rule`);
});

test('the dark and light themes set the same roles; color-scheme follows a theme that is said, and nothing sets it where none is', () => {
  const dark = blockOf(sheets, PRELUDE.dark);
  const light = blockOf(sheets, PRELUDE.light);
  assert.deepEqual([...props(light).keys()].sort(), [...props(dark).keys()].sort());
  // The same places but the root that says nothing, and the one the parts have found dark.
  const said = sheet('tokens.css').blocks.filter((b) => b.decls.some((d) => d.prop === 'color-scheme'));
  assert.deepEqual(said.map((b) => [selectors(b.prelude), b.decls.map((d) => d.value)]), [[selectors(PRELUDE.dark).slice(0, 2), ['dark']], [['[data-theme="light"]'], ['light']]]);
  assert.deepEqual([selectors(PRELUDE.dark)[2], selectors(PRELUDE.light)[0]], [':root:where([data-pu-theme="dark"]:not([data-theme="light"]))', ':where(:root)']);
  // The light theme's settled values: the surround a light grey (never white), panels a hair under white, white on top.
  const l = context(sheets, 'light', 'compact');
  const hex = (n: string) => resolve(l, l.get(n) ?? '');
  assert.equal(hex('--pu-ground'), '#f0f0f2');
  assert.equal(hex('--pu-ground-panel'), '#fbfbfc');
  assert.equal(hex('--pu-ground-raised'), '#ffffff');
  assert.equal(hex('--pu-ink-1'), '#0e0f11');
  assert.equal(hex('--pu-accent'), '#5b45e0');
});

test('every ink holds its contrast on every ground and fill, in both themes and all three scopes', () => {
  const checks = measure(sheets);
  assert.equal(new Set(checks.map((k) => `${k.theme}/${k.scope}`)).size, THEMES.length * SCOPES.length);
  const failing = checks
    .filter((k) => k.need > 0 && k.ratio < k.need)
    .map((k) => `${k.theme} ${k.scope}: ${k.ink} on ${k.on} is ${k.ratio.toFixed(2)}, needs ${k.need}`);
  assert.deepEqual(failing, []);
  // No pair of an ink and a fill is excused: a count in a chosen chip on a popover is ink 3 on the chosen fill.
  assert.deepEqual(checks.filter((k) => k.need === 0 && ['--pu-ink-1', '--pu-ink-2', '--pu-ink-3'].includes(k.ink)), []);
});

test('what stands in a section’s head is quieter at rest and still read: words 4.5 : 1, signs 3 : 1', () => {
  const rest = sheets.flatMap((s) => s.blocks).find((b) => b.prelude === '.pu-section__actions' && b.path.length === 2)!;
  const quiet = Number(rest.decls.find((d) => d.prop === 'opacity')!.value);
  assert.ok(quiet < 1);
  for (const theme of THEMES)
    for (const scope of SCOPES) {
      const map = context(sheets, theme, scope);
      const panel = colourOf(map, '--pu-ground-panel');
      for (const [ink, need] of [['--pu-ink-1', 4.5], ['--pu-ink-2', 4.5], ['--pu-ink-3', 3]] as const) {
        const full = colourOf(map, ink);
        const ratio = contrast(over({ ...full, a: full.a * quiet }, panel), panel);
        assert.ok(ratio >= need, `${theme} ${scope}: ${ink} at ${quiet} is ${ratio.toFixed(2)}, needs ${need}`);
      }
    }
});

test('a filled, chosen control: the accent mixed 76% with black in OKLab, white words on it', () => {
  const f = fills(sheets);
  assert.equal(f.dark.fill, '#6155b1');
  assert.equal(f.dark.hover, '#7465d1');
  const white = parseColour('#ffffff');
  const dark = context(sheets, 'dark', 'compact');
  assert.equal(contrast(white, colourOf(dark, '--pu-accent-fill')).toFixed(2), '6.11');
  assert.equal(contrast(white, colourOf(dark, '--pu-accent-fill-hover')).toFixed(2), '4.64');
  // Words never stand on the plain dark accent: white on it is under 4.5.
  assert.ok(contrast(white, parseColour('#8f7dff')) < 4.5);
  // Light: the deep accent carries white words itself.
  assert.equal(f.light.fill, '#5b45e0');
  assert.ok(contrast(white, parseColour(f.light.fill)) >= 4.5);
});

test('failures are danger, never the warning colour', () => {
  for (const t of THEMES) {
    const m = context(sheets, t, 'compact');
    assert.notEqual(resolve(m, m.get('--pu-danger') ?? ''), resolve(m, m.get('--pu-warning') ?? ''));
  }
});

test('seven numbered kind hues, a group, and nothing named after a kind', () => {
  const dark = props(blockOf(sheets, PRELUDE.dark));
  const kinds = [...dark.keys()].filter((n) => n.startsWith('--pu-kind-'));
  assert.deepEqual(kinds, ['--pu-kind-1', '--pu-kind-2', '--pu-kind-3', '--pu-kind-4', '--pu-kind-5', '--pu-kind-6', '--pu-kind-7', '--pu-kind-group', '--pu-kind-tint']);
});

test('round things are true circles: a 50% radius always comes with corner-shape: round', () => {
  for (const b of all) {
    const radius = b.decls.find((d) => d.prop === 'border-radius');
    if (radius && /50%|--pu-radius-round/.test(radius.value))
      assert.ok(b.decls.some((d) => d.prop === 'corner-shape' && d.value === 'round'), `${b.file}: ${b.prelude}`);
  }
});

test('corners: a superellipse, and every radius at 0.8 where corner-shape is not drawn', () => {
  const raw = props(blockOf(sheets, PRELUDE.raw));
  assert.equal(raw.get('--pu-corner-shape'), 'superellipse(1.6)');
  const fallback = blockOf(sheets, ':root', ['@supports not (corner-shape: superellipse(2))']);
  assert.equal(props(fallback).get('--pu-radius-scale'), '0.8');
  const derived = props(blockOf(sheets, PRELUDE.derived));
  for (const [n, v] of derived) if (n.startsWith('--pu-radius-')) assert.match(v, /\* var\(--pu-radius-scale\)\)$/, n);
});

test('what a part draws in its ::before and ::after, a line on its edge or a ring round it, has the part’s own corner; the ends of a pill are half circles', () => {
  const parts = '[class^="pu-"], [class*=" pu-"]';
  for (const half of ['::before', '::after']) {
    const rule = all.filter((b) => selectors(b.prelude).includes(`:where(${parts})${half}`)).flatMap((b) => b.decls);
    assert.deepEqual(rule.filter((d) => d.prop === 'corner-shape').map((d) => d.value), ['inherit'], half);
  }
  // A box no thicker than twice its radius, in any density: thinner than 3 px no eye tells the two apart.
  for (const scope of SCOPES) {
    const map = context(sheets, 'dark', scope);
    /** What is written of its size, in px; nothing where it reads what a part sets on itself. */
    const size = (b: Block, ...names: string[]): number => {
      const value = b.decls.find((d) => names.includes(d.prop))?.value ?? '';
      return (value.match(/--[\w-]+/g) ?? []).every((name) => map.has(name)) ? px(new Map(map).set('--size', value), '--size') : NaN;
    };
    const halves = all.filter((b) => /::(before|after)/.test(b.prelude));
    const pills = halves.filter((b) => [size(b, 'height', 'block-size'), size(b, 'width', 'inline-size')].some((side) => side > 3 && side <= 2 * size(b, 'border-radius')));
    assert.ok(pills.length >= 6, `${scope}: ${pills.length}`);
    for (const b of pills) assert.ok(b.decls.some((d) => d.prop === 'corner-shape' && d.value === 'round'), `${scope}, ${b.file}: ${b.prelude}`);
  }
});

test('less motion: every duration of the chrome is 0 but the spinner’s, and a press does not give', () => {
  const reduced = props(blockOf(sheets, ':root', ['@media (prefers-reduced-motion: reduce)']));
  const raw = props(blockOf(sheets, PRELUDE.raw));
  for (const n of raw.keys())
    if (n.startsWith('--pu-duration-')) assert.equal(reduced.get(n), n === '--pu-duration-spin' ? '1600ms' : '0ms', n);
  assert.equal(reduced.get('--pu-motion'), '0');
  const derived = props(blockOf(sheets, PRELUDE.derived));
  assert.match(derived.get('--pu-press-scale') ?? '', /var\(--pu-motion\)/);
});

test('focus: the ring on :focus-visible and in a field being typed in, a real outline in a contrast theme', () => {
  const base = sheet('base.css').blocks;
  const ring = base.filter((b) => b.decls.some((d) => d.prop === 'box-shadow' && d.value === 'var(--pu-focus-ring)'));
  assert.equal(ring.length, 1);
  const sel = selectors(ring[0]?.prelude ?? '');
  assert.ok(sel.some((s) => s.endsWith(':focus-visible')));
  assert.ok(sel.some((s) => /input|textarea/.test(s) && s.endsWith(':focus')));
  const forced = base.filter((b) => under(b, '@media (forced-colors: active)'));
  assert.ok(forced.length > 0 && forced.every((b) => b.decls.some((d) => d.prop === 'outline' && /Highlight/.test(d.value))));
  // The ring never shows after a press of the pointer on a button: the plain :focus rule takes the outline away.
  assert.ok(base.some((b) => b.prelude.endsWith(':focus') && b.decls.some((d) => d.prop === 'outline' && d.value === 'none')));
});

test('moving a thing keeps the arrow', () => {
  const carry = sheet('base.css').blocks.filter((b) => b.prelude === ':root[data-pu-gesture="carry"]');
  assert.equal(carry.length, 1);
  assert.equal(props(carry[0] as Block).get('--pu-cursor-now'), 'var(--pu-cursor-arrow)');
});

test('scrollbars: only under data-os windows or linux, outside contrast themes, with every trap answered', () => {
  const blocks = sheet('scrollbars.css').blocks;
  const chromium = '@supports selector(::-webkit-scrollbar) and (not (-moz-appearance: none))';
  const firefox = '@supports (-moz-appearance: none)';
  const notForced = '@media not (forced-colors: active)';
  assert.ok(blocks.length > 0);
  for (const b of blocks) {
    assert.ok(under(b, notForced), `${b.prelude} applies in a contrast theme`);
    const sel = selectors(b.prelude);
    for (const s of sel) {
      assert.match(s, /^\[data-os="(windows|linux)"\]/, `${s} does not hang from the mark`);
      assert.ok(!/:is\(|:where\(/.test(s), `${s}: no :is() or :where() before a scrollbar part`);
      const twin = s.includes('"windows"') ? s.replace('"windows"', '"linux"') : s.replace('"linux"', '"windows"');
      assert.ok(sel.includes(twin), `${s} has no twin for the other system`);
    }
    if (b.prelude.includes('::-webkit-scrollbar')) {
      assert.ok(under(b, chromium), `${b.prelude} is not inside Chromium's block`);
      // Trap 1: Chromium's block never sets the standard pair, which would switch these parts off.
      assert.ok(!b.decls.some((d) => d.prop === 'scrollbar-width' || d.prop === 'scrollbar-color'));
    } else assert.ok(under(b, firefox), `${b.prelude} is neither Chromium's nor Firefox's`);
  }
  // 12 px on a page, 10 in a panel, 8 in the compact scope; no arrows.
  const raw = props(blockOf(sheets, PRELUDE.raw));
  assert.deepEqual(
    [raw.get('--pu-scrollbar-page'), raw.get('--pu-scrollbar-panel'), raw.get('--pu-scrollbar-compact')],
    ['12px', '10px', '8px'],
  );
  assert.ok(blocks.some((b) => b.prelude.includes('::-webkit-scrollbar-button') && b.decls.some((d) => d.prop === 'display' && d.value === 'none')));
  // The traps are written into the CSS's own comments.
  const text = readFileSync(STYLES_DIR + 'scrollbars.css', 'utf8');
  for (const words of ['switches these parts off', ':is() before a scrollbar part', 'Firefox says yes and draws nothing', 'forced-colors: active'])
    assert.ok(text.includes(words), `the comment on "${words}" is missing`);
});

test('the six ranges: one table, contiguous, and every width in a media query is one of its bounds', () => {
  const ranges = readRanges(readFileSync(STYLES_DIR + 'tokens.css', 'utf8'));
  assert.deepEqual(ranges, RANGES.map((r) => ({ ...r })));
  assert.equal(ranges.length, 6);
  assert.equal(ranges[0]?.from, 0);
  assert.equal(ranges.at(-1)?.below, null);
  for (let i = 1; i < ranges.length; i++) assert.equal(ranges[i]?.from, ranges[i - 1]?.below);
  const bounds = new Set<number>(ranges.flatMap((r) => [r.from, r.below]).filter((x) => x !== null));
  // A component answers to its own container, never to the window's range: its container queries are its own
  // measures (the row's wider name from 320 px). Only the foundations' container queries keep to the ranges.
  for (const b of all)
    for (const p of b.path)
      if (/^@media/.test(p) || (/^@container/.test(p) && !b.file.startsWith('components/')))
        for (const m of p.matchAll(/(\d+(?:\.\d+)?)px/g)) assert.ok(bounds.has(Number(m[1])), `${b.file}: ${p} uses ${m[1]}px, not a range's bound`);
});

test('tokens.ts lists exactly what the stylesheets declare (npm run tokens writes it)', () => {
  assert.equal(readFileSync(TOKENS_FILE, 'utf8'), tokensSource(), 'tokens.ts is out of date: run npm run tokens');
  assert.deepEqual([...TOKENS, ...INTERNAL].sort(), [...declared(sheets)].sort());
  for (const n of INTERNAL) assert.ok(isInternal(n));
  // Every internal input is named so in tokens.css's own comment, by its pattern.
  const text = readFileSync(STYLES_DIR + 'tokens.css', 'utf8');
  for (const pattern of ['--pu-scope-*', '--pu-*-lift', '--pu-*-share', '--pu-cursor-now', '--pu-keeps-*']) assert.ok(text.includes(pattern), pattern);
});

/** A length token worked out to pixels, under a theme and a scope (base radius 20, corner-shape drawn). */
function px(map: Map<string, string>, name: string): number {
  const text = resolve(map, map.get(name) ?? '', [name]);
  return Number(arithmetic(text.replace(/calc/g, '').replace(/px/g, '')).toFixed(4));
}

const SIZES = [
  '--pu-control-sm', '--pu-control-md', '--pu-control-lg', '--pu-target', '--pu-row', '--pu-gap', '--pu-edge', '--pu-handle-hit',
  '--pu-type', '--pu-type-sm', '--pu-type-title', '--pu-type-field', '--pu-type-big',
  '--pu-icon-sm', '--pu-icon-md', '--pu-icon-lg', '--pu-scrollbar',
  '--pu-radius-control', '--pu-radius-asset', '--pu-radius-xs', '--pu-radius-sm', '--pu-radius-md',
  '--pu-radius-lg', '--pu-radius-xl', '--pu-radius-2xl', '--pu-radius-3xl',
] as const;

test('the public API, as a snapshot: every token name, the sizes of each scope and the six ranges', () => {
  const snapshot = JSON.parse(readFileSync(STYLES_DIR + 'tokens.snapshot.json', 'utf8')) as {
    names: string[];
    sizes: Record<Scope, Record<string, number>>;
    ranges: number[];
  };
  // A rename, an addition or a removal of a public token changes this list: the snapshot is then updated by hand,
  // and the change written in the changelog.
  assert.deepEqual([...TOKENS].sort(), snapshot.names);
  for (const scope of SCOPES) {
    const map = context(sheets, 'dark', scope);
    const now = Object.fromEntries(SIZES.map((n) => [n, px(map, n)]));
    assert.deepEqual(now, snapshot.sizes[scope], scope);
  }
  assert.deepEqual(RANGES.map((r) => r.below).filter((b) => b !== null), snapshot.ranges);
});

test('the base touches POP UI’s own elements and data-pu-* attributes only', () => {
  const strip = (s: string) => {
    let out = s;
    for (let prev = ''; prev !== out; ) {
      prev = out;
      out = out.replace(/\([^()]*\)/g, '');
    }
    return out;
  };
  // Rules alone: what stands in one under a condition is of the same elements, and the steps of a motion are of none.
  for (const b of sheet('base.css').blocks.filter((one) => !one.prelude.startsWith('@') && !one.path.some((p) => p.startsWith('@keyframes')))) {
    for (const s of selectors(b.prelude)) {
      assert.match(s, /pu-/, `${s} is not scoped to POP UI's elements`);
      const bare = strip(s).replace(/\[[^\]]*\]/g, '[]');
      // No combinator reaches into what is inside a part (a field of yours stays yours), but the gesture's cursor.
      if (s !== ':root[data-pu-gesture] *') assert.ok(!/[\s>+~]/.test(bare.trim()), `${s} reaches into other elements`);
    }
  }
});

test('the typed-field arm of the focus ring is a text-entry field of POP UI’s own, never a checkbox, slider or button', () => {
  const ring = sheet('base.css').blocks.filter((b) => b.decls.some((d) => d.value === 'var(--pu-focus-ring)'));
  const typed = selectors(ring[0]?.prelude ?? '').filter((s) => s.endsWith(':focus'));
  assert.equal(typed.length, 1);
  const s = typed[0] ?? '';
  for (const type of ['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'color', 'file', 'image'])
    assert.ok(s.includes(`[type="${type}"]`), `a ${type} input would show the ring after a press of the pointer`);
  assert.ok(/input:not\(/.test(s) && s.includes('textarea'));
  // The browser's own outline is taken away wherever the ring is drawn, so it is never drawn twice.
  const off = sheet('base.css').blocks.find((b) => b.prelude === ':where([class^="pu-"], [class*=" pu-"]):focus');
  assert.ok(off?.decls.some((d) => d.prop === 'outline' && d.value === 'none'));
  assert.ok(s.endsWith(':where([class^="pu-"], [class*=" pu-"]):focus'), 'the typed field must itself be POP UI\'s');
});

test('what is made from the theming roles is made in the one rule that runs on :root, [data-theme], .dark and [data-density]', () => {
  const derived = blockOf(sheets, PRELUDE.derived);
  const themingRoles = /var\(--pu-(accent|on-accent|key|key-mark|radius-base|radius-scale)\)/;
  for (const s of [sheet('tokens.css'), sheet('scopes.css')])
    for (const b of s.blocks)
      for (const d of b.decls)
        if (d.prop.startsWith('--') && themingRoles.test(d.value))
          assert.equal(b, derived, `${d.prop} is made from a theming role in ${b.prelude}, where it is not redone`);
  // Setting the accent where the rule runs remakes the fill; setting the base radius remakes comfortable's corners.
  for (const theme of THEMES) {
    const map = context(sheets, theme, 'comfortable');
    map.set('--pu-accent', '#ff0000');
    map.set('--pu-radius-base', '8px');
    const fill = colourOf(map, '--pu-accent-fill');
    assert.ok(fill.r > 0.5 && fill.g < 0.05 && fill.b < 0.05, `${theme}: the fill did not follow the accent`);
    assert.equal(px(map, '--pu-radius-control'), 8);
    assert.equal(px(map, '--pu-radius-xs'), 1.6);
  }
  const compact = context(sheets, 'dark', 'compact');
  compact.set('--pu-radius-base', '8px');
  assert.equal(px(compact, '--pu-radius-control'), 7, 'compact keeps its own corners');
});

test('under touch POP UI draws no scrollbar of its own, chosen or by the pointer, in Chromium and in Firefox', () => {
  assert.equal(props(blockOf(sheets, PRELUDE.touch)).get('--pu-scrollbar'), '0px');
  assert.equal(props(blockOf(sheets, PRELUDE.coarse, ['@media (pointer: coarse)'])).get('--pu-scrollbar'), '0px');
  // Firefox draws only the standard pair, so under touch both go back to the system's.
  const firefox = sheet('scrollbars.css').blocks.filter((b) => under(b, '@supports (-moz-appearance: none)'));
  const handsBack = (b: Block) =>
    b.decls.some((d) => d.prop === 'scrollbar-width' && d.value === 'auto') && b.decls.some((d) => d.prop === 'scrollbar-color' && d.value === 'auto');
  const chosen = firefox.filter((b) => handsBack(b) && !under(b, '@media (pointer: coarse)'));
  const coarse = firefox.filter((b) => handsBack(b) && under(b, '@media (pointer: coarse)'));
  assert.equal(chosen.length, 1);
  assert.equal(coarse.length, 1);
  for (const os of ['windows', 'linux']) {
    for (const s of [`[data-os="${os}"] [data-density="touch"]`, `[data-os="${os}"] [data-density="touch"] *`, `[data-os="${os}"][data-density="touch"] *`])
      assert.ok(selectors(chosen[0]?.prelude ?? '').includes(s), s);
    for (const s of [`[data-os="${os}"]:not([data-density])`, `[data-os="${os}"]:not([data-density]) *`])
      assert.ok(selectors(coarse[0]?.prelude ?? '').includes(s), s);
  }
  // They come after the rules that set the thin bar, so they win at equal or greater weight.
  const order = firefox.map((b) => b.decls.some((d) => d.value === 'thin'));
  assert.ok(order.indexOf(true) < firefox.indexOf(chosen[0] as Block));
});
