// The foundations of release 0.1 read from the stylesheets: the type roles in every scope, the kind hues (their slots,
// their contrast as marks and under words), the motion timings and curves, and the icons' grid. Like styles.test.ts,
// no browser: the CSS is read by scripts/styles/css.ts and its values worked out by scripts/styles/contrast.ts.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, SCOPES, THEMES, blockOf, colourOf, context, resolve, type Scope } from '../../scripts/styles/contrast.ts';
import { contrast, over, parseColour } from '../../scripts/styles/colour.ts';
import { DURATIONS, EASES, SCALES } from './motion.ts';
import { KIND_HUES, KIND_SHOWN } from './kinds.ts';
import { TOKENS } from './tokens.ts';

const sheets = loadSheets();
const base = sheets.find((s) => s.file === 'base.css')?.blocks ?? [];
const rule = (prelude: string): Block => {
  const found = base.filter((b) => b.prelude === prelude);
  assert.equal(found.length, 1, `one rule for ${prelude}`);
  return found[0] as Block;
};
const decl = (b: Block, prop: string) => b.decls.find((d) => d.prop === prop)?.value;

/* ------------------------------------------------------------------------------------------------- type roles */

/** The spec's table: weight, size in each scope (compact, comfortable, touch), leading, family. */
const ROLES = {
  label: { weight: 500, sizes: [12, 13, 15], leading: '1', family: 'sans' },
  number: { weight: 500, sizes: [12, 13, 15], leading: '1', family: 'sans' },
  caption: { weight: 400, sizes: [11, 11, 13], leading: '1.35', family: 'sans' },
  title: { weight: 600, sizes: [12, 15, 17], leading: '1.2', family: 'sans' },
  field: { weight: 500, sizes: [12, 15, 16], leading: '1', family: 'sans' },
  big: { weight: 600, sizes: [20, 28, 28], leading: '1', family: 'sans' },
  code: { weight: 400, sizes: [12, 13, 15], leading: '1.6', family: 'mono' },
} as const;

test('each type role is one font token, with its weight, size, leading and family in every scope', () => {
  for (const [i, scope] of SCOPES.entries()) {
    const map = context(sheets, 'dark', scope);
    const family = (f: 'sans' | 'mono') => resolve(map, `var(--pu-font-${f})`);
    for (const [role, want] of Object.entries(ROLES)) {
      const font = resolve(map, map.get(`--pu-font-${role}`) ?? '');
      assert.equal(font, `${want.weight} ${want.sizes[i]}px / ${want.leading} ${family(want.family)}`, `${role} in ${scope}`);
    }
  }
});

test('under touch no type is under 13 px and a field is 16 px, so a phone never zooms into it', () => {
  const touch = context(sheets, 'dark', 'touch');
  for (const n of ['--pu-type', '--pu-type-sm', '--pu-type-title', '--pu-type-field', '--pu-type-big'])
    assert.ok(Number.parseFloat(resolve(touch, touch.get(n) ?? '')) >= 13, n);
  assert.equal(touch.get('--pu-type-field'), '16px');
});

test('the font tokens are made where a scope is set, so a scope inside another gets its own sizes', () => {
  const derived = props(blockOf(sheets, PRELUDE.derived));
  for (const role of Object.keys(ROLES)) assert.ok(derived.has(`--pu-font-${role}`), role);
  for (const p of [PRELUDE.raw, PRELUDE.dark, PRELUDE.light, PRELUDE.compact, PRELUDE.comfortable, PRELUDE.touch])
    for (const n of props(blockOf(sheets, p)).keys()) assert.ok(!/^--pu-font-(?!sans$|mono$)/.test(n), `${n} is set in ${p}`);
});

test('each .pu-type-* class reads its font token; every number that changes in place is tabular', () => {
  for (const role of Object.keys(ROLES)) assert.equal(decl(rule(`.pu-type-${role}`), 'font'), `var(--pu-font-${role})`, role);
  for (const role of ['number', 'field', 'big']) assert.equal(decl(rule(`.pu-type-${role}`), 'font-variant-numeric'), 'tabular-nums', role);
  for (const role of ['label', 'caption', 'title', 'code']) assert.equal(decl(rule(`.pu-type-${role}`), 'font-variant-numeric'), undefined, role);
  assert.equal(decl(rule('.pu-type-big'), 'letter-spacing'), '-0.02em');
  assert.equal(decl(rule('.pu-type-wraps'), 'line-height'), '1.3');
  // No class sets a size of its own: sizes come only from the scope.
  for (const b of base) if (b.prelude.startsWith('.pu-type-')) assert.ok(!b.decls.some((d) => d.prop === 'font-size'), b.prelude);
});

/* ------------------------------------------------------------------------------------------------- kind hues */

const HUES = {
  dark: ['#6ea8ff', '#a78bfa', '#f47ac0', '#62d58a', '#4fd1c5', '#f5f5f7', '#fb923c'],
  light: ['#3e74d6', '#7357e8', '#cf3f8c', '#1f8f55', '#0f8a80', '#6a6c73', '#c95f12'],
} as const;

test('the kind hues: seven slots and a group, their values in both themes, listed in kinds.ts as the CSS has them', () => {
  for (const theme of THEMES) {
    const map = context(sheets, theme, 'compact');
    HUES[theme].forEach((hex, i) => assert.equal(resolve(map, `var(--pu-kind-${i + 1})`), hex, `${theme} ${i + 1}`));
  }
  assert.deepEqual(KIND_HUES.map((k) => k.slot), ['1', '2', '3', '4', '5', '6', '7', 'group']);
  for (const k of KIND_HUES) {
    assert.ok((TOKENS as readonly string[]).includes(k.token), k.token);
    assert.equal(decl(rule(`[data-pu-kind-hue="${k.slot}"]`), '--pu-kind'), `var(${k.token})`, k.slot);
  }
  assert.ok(rule(`.${KIND_SHOWN.dot}`) && rule(`.${KIND_SHOWN.tint}`));
});

test('a kind’s dot is a true circle, and its tint is the whole fill at --pu-kind-tint', () => {
  const dot = rule('.pu-kind-dot');
  assert.equal(decl(dot, 'corner-shape'), 'round');
  assert.equal(decl(dot, 'width'), decl(dot, 'height'));
  assert.match(decl(rule('.pu-kind-tint'), 'background') ?? '', /var\(--pu-kind-tint\)/);
  for (const theme of THEMES) assert.equal(context(sheets, theme, 'compact').get('--pu-kind-tint'), '20%');
});

// Ink 2 on a 30% tint of hue 6 (near white) in the dark theme is 4.00 : 1, so a tint above the default 20% takes ink 1
// for its words (tokens.css says so by the kinds).
test('on a tint of every hue over a panel, in both themes: ink 1 holds 4.5 : 1 up to 30%, ink 2 up to 20%', () => {
  const failing: string[] = [];
  for (const theme of THEMES) {
    const map = context(sheets, theme, 'compact');
    const panel = colourOf(map, '--pu-ground-panel');
    for (let n = 1; n <= 7; n++)
      for (const share of [10, 20, 30]) {
        const tint = over(parseColour(`color-mix(in srgb, ${resolve(map, `var(--pu-kind-${n})`)} ${share}%, transparent)`), panel);
        for (const ink of share > 20 ? ['--pu-ink-1'] : ['--pu-ink-1', '--pu-ink-2']) {
          const ratio = contrast(over(colourOf(map, ink), tint), tint);
          if (ratio < 4.5) failing.push(`${theme}: ${ink} on ${share}% of kind ${n} is ${ratio.toFixed(2)}`);
        }
      }
  }
  assert.deepEqual(failing, []);
  // The one case that sets the rule, measured so it is seen if the values change.
  const dark = context(sheets, 'dark', 'compact');
  const tint = over(parseColour(`color-mix(in srgb, ${resolve(dark, 'var(--pu-kind-6)')} 30%, transparent)`), colourOf(dark, '--pu-ground-panel'));
  assert.ok(contrast(over(colourOf(dark, '--pu-ink-2'), tint), tint) < 4.5);
});

/* ------------------------------------------------------------------------------------------------ motion */

/** The time model's one spelling of a curve: cubic-bezier, x in 0 to 1, y in -4 to 4, at most four decimals, ", ". */
const SPELLING = /^cubic-bezier\(((?:-?\d+(?:\.\d{1,4})?)(?:, (?:-?\d+(?:\.\d{1,4})?)){3})\)$/;

function readSpelling(text: string): number[] | null {
  const m = SPELLING.exec(text);
  if (!m) return null;
  const n = (m[1] ?? '').split(', ').map(Number);
  const [x1 = -1, y1 = 9, x2 = -1, y2 = 9] = n;
  if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1 || Math.abs(y1) > 4 || Math.abs(y2) > 4) return null;
  // Numbers as the model writes them: no trailing zeros, no leading plus.
  if (n.map(String).join(', ') !== m[1]) return null;
  return n;
}

test('motion.ts holds the durations, curves and scales tokens.css sets', () => {
  const raw = props(blockOf(sheets, PRELUDE.raw));
  const kebab = (k: string) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const set = [...raw.keys()].filter((n) => n.startsWith('--pu-duration-'));
  assert.deepEqual(set.sort(), Object.keys(DURATIONS).map((k) => `--pu-duration-${kebab(k)}`).sort());
  for (const [k, ms] of Object.entries(DURATIONS)) assert.equal(raw.get(`--pu-duration-${kebab(k)}`), `${ms}ms`, k);
  assert.deepEqual([...raw.keys()].filter((n) => n.startsWith('--pu-ease-')).sort(), Object.keys(EASES).map((k) => `--pu-ease-${k}`).sort());
  for (const [k, curve] of Object.entries(EASES)) assert.equal(raw.get(`--pu-ease-${k}`), curve, k);
  assert.equal(raw.get('--pu-open-scale'), String(SCALES.open));
  assert.equal(raw.get('--pu-close-scale'), String(SCALES.close));
  for (const scope of ['compact', 'comfortable'] as Scope[]) {
    const map = context(sheets, 'dark', scope);
    map.set('--pu-motion', '1');
    assert.equal(Number(resolve(map, 'var(--pu-press-scale)')).toFixed(4), SCALES.press.toFixed(4), scope);
  }
  assert.equal(resolve(context(sheets, 'dark', 'touch'), 'var(--pu-press-scale)'), '1');
});

test('every curve is the time model’s spelling of a standard curve, and nothing in the chrome overshoots', () => {
  for (const [k, curve] of Object.entries(EASES)) {
    const n = readSpelling(curve);
    assert.ok(n, `${k}: ${curve} is not in the stored spelling`);
    const [, y1 = 0, , y2 = 0] = n;
    assert.ok(y1 >= 0 && y1 <= 1 && y2 >= 0 && y2 <= 1, `${k} overshoots`);
  }
  // colour is CSS's own ease, written out.
  assert.deepEqual(readSpelling(EASES.colour), [0.25, 0.1, 0.25, 1]);
  assert.deepEqual(readSpelling(EASES.out), [0.22, 1, 0.36, 1]);
});

test('closing takes half as long as opening; only the two loops last longer than 400 ms', () => {
  assert.equal(DURATIONS.close * 2, DURATIONS.open);
  assert.ok(DURATIONS.sheetClose < DURATIONS.sheet);
  for (const [k, ms] of Object.entries(DURATIONS)) if (k !== 'pulse' && k !== 'spin') assert.ok(ms <= 400, k);
  assert.ok(DURATIONS.press < DURATIONS.fast && DURATIONS.fast < DURATIONS.open);
});

/* ------------------------------------------------------------------------------------------------ icons */

test('icons: drawn on a 16 px grid with a 1.5 px line, shown at 16 px or at the scope’s three sizes, never squeezed', () => {
  const raw = props(blockOf(sheets, PRELUDE.raw));
  assert.equal(raw.get('--pu-icon-grid'), '16px');
  assert.equal(raw.get('--pu-icon-stroke'), '1.5px');
  const icon = rule('.pu-icon');
  assert.equal(decl(icon, 'width'), 'var(--pu-icon-grid)');
  assert.equal(decl(icon, 'height'), 'var(--pu-icon-grid)');
  assert.equal(decl(icon, 'stroke-width'), 'var(--pu-icon-stroke)');
  assert.equal(decl(icon, 'flex'), 'none');
  for (const size of ['sm', 'md', 'lg']) {
    const b = rule(`.pu-icon[data-pu-size="${size}"]`);
    assert.equal(decl(b, 'width'), `var(--pu-icon-${size})`);
    assert.equal(decl(b, 'height'), `var(--pu-icon-${size})`);
  }
  assert.deepEqual(selectors(icon.prelude), ['.pu-icon']);
});
