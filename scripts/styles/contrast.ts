// Every ink of POP UI's tokens measured on every ground and fill it is drawn on, in both themes and all three
// density scopes, by WCAG 2's contrast ratio. The colours are worked out from the stylesheets themselves (their
// var(), calc() and color-mix()), so the figures are what a browser paints.
//
//   node scripts/styles/contrast.ts      prints the table as markdown

import { loadSheets, props, selectors, type Block, type Sheet } from './css.ts';
import { contrast, over, parseColour, toHex, type Rgba } from './colour.ts';

export type Theme = 'dark' | 'light';
export type Scope = 'compact' | 'comfortable' | 'touch';
export const THEMES: readonly Theme[] = ['dark', 'light'];
export const SCOPES: readonly Scope[] = ['compact', 'comfortable', 'touch'];

const LAYER = '@layer pop-ui.tokens';

/** The block of tokens.css or scopes.css with exactly this prelude, outside any @media or @supports. */
export function blockOf(sheets: readonly Sheet[], prelude: string, under: string[] = []): Block {
  const want = [LAYER, ...under, prelude].join(' > ');
  const found = sheets.flatMap((s) => s.blocks).filter((b) => b.path.join(' > ') === want);
  if (found.length !== 1) throw new Error(`expected one block at ${want}, found ${found.length}`);
  return found[0] as Block;
}

export const PRELUDE = {
  raw: ':root',
  dark: '[data-theme="dark"], .dark:where(:not([data-theme="light"])), :root:where([data-pu-theme="dark"]:not([data-theme="light"]))',
  light: ':where(:root), [data-theme="light"]',
  compact: ':root, [data-density="compact"]',
  comfortable: '[data-density="comfortable"]',
  touch: '[data-density="touch"]',
  coarse: ':root:not([data-density])',
  derived: ':root, [data-theme], .dark, [data-density]',
} as const;

/** The custom properties an element sees under a theme and a scope, as written (var() not yet resolved). */
export function context(sheets: readonly Sheet[], theme: Theme, scope: Scope): Map<string, string> {
  const map = new Map<string, string>();
  const add = (b: Block) => props(b).forEach((v, k) => map.set(k, v));
  add(blockOf(sheets, PRELUDE.raw));
  add(blockOf(sheets, PRELUDE[theme]));
  add(blockOf(sheets, PRELUDE[scope]));
  add(blockOf(sheets, PRELUDE.derived));
  return map;
}

/** Replaces var(--x[, fallback]) with what --x holds, until none is left. */
export function resolve(map: Map<string, string>, value: string, seen: string[] = []): string {
  let out = '';
  let i = 0;
  while (i < value.length) {
    const at = value.indexOf('var(', i);
    if (at === -1) {
      out += value.slice(i);
      break;
    }
    out += value.slice(i, at);
    let depth = 0;
    let end = at + 3;
    for (; end < value.length; end++) {
      if (value[end] === '(') depth++;
      if (value[end] === ')' && --depth === 0) break;
    }
    const inner = value.slice(at + 4, end);
    const comma = inner.indexOf(',');
    const name = (comma === -1 ? inner : inner.slice(0, comma)).trim();
    const fallback = comma === -1 ? null : inner.slice(comma + 1).trim();
    if (seen.includes(name)) throw new Error(`a loop of var(): ${[...seen, name].join(' → ')}`);
    const held = map.get(name);
    if (held === undefined && fallback === null) throw new Error(`${name} is read but not set`);
    out += resolve(map, held ?? fallback ?? '', [...seen, name]);
    i = end + 1;
  }
  return evalCalc(out);
}

/** Works out calc() of plain numbers (no units), innermost first. Leaves a calc with units as it is. */
function evalCalc(text: string): string {
  return text.replace(/calc\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, (whole, inner: string) => {
    if (/[a-z%]/i.test(inner)) return whole;
    return String(arithmetic(inner));
  });
}

export function arithmetic(text: string): number {
  const tokens = text.match(/\d*\.?\d+(?:e[+-]?\d+)?|[-+*/()]/gi) ?? [];
  let i = 0;
  const peek = () => tokens[i];
  const factor = (): number => {
    const t = tokens[i++];
    if (t === '(') {
      const v = sum();
      i++;
      return v;
    }
    if (t === '-') return -factor();
    return Number(t);
  };
  const product = (): number => {
    let v = factor();
    while (peek() === '*' || peek() === '/') v = tokens[i++] === '*' ? v * factor() : v / factor();
    return v;
  };
  const sum = (): number => {
    let v = product();
    while (peek() === '+' || peek() === '-') v = tokens[i++] === '+' ? v + product() : v - product();
    return v;
  };
  return sum();
}

export function colourOf(map: Map<string, string>, name: string): Rgba {
  const value = map.get(name);
  if (value === undefined) throw new Error(`${name} is not set`);
  return parseColour(resolve(map, value, [name]));
}

/** One measured pair. */
export type Check = {
  theme: Theme;
  scope: Scope;
  ink: string;
  on: string;
  ratio: number;
  /** 4.5 for words, 3 for a mark (a ring, a dot, a thumb, a line that must be seen); 0 where nothing is promised. */
  need: number;
  what: string;
};

/** Opaque grounds, deepest first. */
export const GROUNDS = ['--pu-ground', '--pu-ground-sunken', '--pu-ground-panel', '--pu-ground-sheet', '--pu-ground-raised'] as const;

/** Translucent fills, measured over a panel (where wells and rows sit) and over what floats (menus). */
export const FILLS = [
  '--pu-well',
  '--pu-well-hover',
  '--pu-fill-1',
  '--pu-fill-2',
  '--pu-fill-3',
  '--pu-fill-chosen',
  '--pu-press',
  '--pu-accent-soft',
  '--pu-key-soft',
] as const;

export const FILLS_UNDER = ['--pu-ground-panel', '--pu-ground-raised'] as const;

/** The inks that carry words, held to 4.5 : 1 on every ground and fill. */
export const TEXT_INKS = ['--pu-ink-1', '--pu-ink-2', '--pu-ink-3'] as const;

/** The colours that carry words of their own: what is keyed, and the four statuses. Each has a soft fill, `<name>-soft`. */
export const TONES = ['--pu-key', '--pu-info', '--pu-success', '--pu-warning', '--pu-danger'] as const;

export function measure(sheets: readonly Sheet[] = loadSheets()): Check[] {
  const out: Check[] = [];
  for (const theme of THEMES)
    for (const scope of SCOPES) {
      const map = context(sheets, theme, scope);
      const col = (name: string) => colourOf(map, name);
      const panel = col('--pu-ground-panel');
      const push = (ink: string, on: string, fg: Rgba, bg: Rgba, need: number, what: string) =>
        out.push({ theme, scope, ink, on, ratio: contrast(fg, bg), need, what });

      // Words in the three inks, on every ground, and on every fill over a panel and over what floats.
      for (const ink of TEXT_INKS) {
        for (const g of GROUNDS) push(ink, g, col(ink), col(g), 4.5, 'words');
        for (const under of FILLS_UNDER)
          for (const f of FILLS) push(ink, `${f} over ${under}`, col(ink), over(col(f), col(under)), 4.5, 'words');
      }

      // Disabled words: measured, exempt (WCAG 1.4.3 excepts inactive controls).
      push('--pu-ink-off', '--pu-ground-panel', col('--pu-ink-off'), panel, 0, 'disabled, exempt');

      // White words on a filled, chosen control; never on the plain accent.
      push('--pu-on-accent', '--pu-accent-fill', col('--pu-on-accent'), col('--pu-accent-fill'), 4.5, 'words');
      push('--pu-on-accent', '--pu-accent-fill-hover', col('--pu-on-accent'), col('--pu-accent-fill-hover'), 4.5, 'words');
      push('--pu-on-accent', '--pu-accent', col('--pu-on-accent'), col('--pu-accent'), 0, 'never used for words');

      // Keyed words and status words: on every ground and in a well, and on their own soft fill over each (a Badge; the tick or
      // the number of a finished step in a StepsCard).
      const well = over(col('--pu-well'), panel);
      for (const ink of TONES) {
        for (const [g, ground] of [...GROUNDS.map((g) => [g, col(g)] as const), ['--pu-well over --pu-ground-panel', well] as const]) {
          push(ink, g, col(ink), ground, 4.5, 'words');
          push(ink, `${ink}-soft over ${g}`, col(ink), over(col(`${ink}-soft`), ground), 4.5, 'words on their own fill');
        }
      }

      // Over a picture: the worst pictures are white and black.
      for (const pic of ['#ffffff', '#000000'])
        push('--pu-over-ink', `--pu-over-ground over ${pic}`, col('--pu-over-ink'), over(col('--pu-over-ground'), parseColour(pic)), 4.5, 'words');

      // Marks, held to 3 : 1: the focus ring, the accent, the fill as a shape, the key's diamond, kinds, statuses.
      for (const g of ['--pu-ground', '--pu-ground-panel', '--pu-ground-raised'])
        push('--pu-accent', g, col('--pu-accent'), col(g), 3, 'the focus ring, a mark');
      push('--pu-accent', '--pu-well over --pu-ground-panel', col('--pu-accent'), over(col('--pu-well'), panel), 3, 'the focus ring');
      push('--pu-on-accent', '--pu-accent-fill (the ring on a fill)', col('--pu-on-accent'), col('--pu-accent-fill'), 3, 'the focus ring');
      push('--pu-accent-fill', '--pu-ground-panel', col('--pu-accent-fill'), panel, 3, 'a filled control as a shape');
      push('--pu-accent-line', '--pu-ground-panel', col('--pu-accent-line'), panel, 0, 'decoration only');
      const keyMark = col('--pu-key-mark');
      const keyEdge = col('--pu-key-edge');
      const keyHolds = contrast(keyMark, panel) >= 3;
      push('--pu-key-mark', '--pu-ground-panel', keyMark, panel, keyHolds ? 3 : 0, keyHolds ? 'the diamond' : 'the diamond, held by its edge');
      if (!keyHolds) push('--pu-key-edge', '--pu-ground-panel', keyEdge, panel, 3, "the diamond's edge");
      // The sign of keys on a row, which has no edge: at rest, under the pointer, chosen, pressed and carried.
      const sign = col('--pu-timeline-key-mark');
      for (const g of ['--pu-ground-panel', '--pu-ground-raised']) push('--pu-timeline-key-mark', g, sign, col(g), 3, 'the sign of keys on a row');
      for (const f of ['--pu-well', '--pu-accent-soft', '--pu-press'])
        push('--pu-timeline-key-mark', `${f} over --pu-ground-panel`, sign, over(col(f), panel), 3, 'the sign of keys on a row');
      for (const g of ['--pu-ground', '--pu-ground-panel'])
        for (const k of [1, 2, 3, 4, 5, 6, 7].map((n) => `--pu-kind-${n}`).concat('--pu-kind-group')) push(k, g, col(k), col(g), 3, 'a mark');
      // A kind's sign in a list of layers, on the tint of its own hue: at rest, under the pointer and chosen. It is tinted
      // by the row's own share (--pu-layerrow-tint), not the default one.
      for (const k of [1, 2, 3, 4, 5, 6, 7].map((n) => `--pu-kind-${n}`).concat('--pu-kind-group')) {
        const tint = parseColour(`color-mix(in srgb, ${resolve(map, `var(${k})`)} ${resolve(map, 'var(--pu-layerrow-tint)')}, transparent)`);
        for (const [on, row] of [['the panel', panel], ...['--pu-well', '--pu-accent-soft'].map((f) => [`${f} over the panel`, over(col(f), panel)] as const), ['--pu-accent-soft over the sunken ground', over(col('--pu-accent-soft'), col('--pu-ground-sunken'))]] as const)
          push(k, `its tint on ${on}`, col(k), over(tint, row), 3, 'a layer’s sign');
      }

      // The scrollbar's thumb: findable at rest, a control's 3 : 1 under the pointer and held.
      for (const g of GROUNDS) {
        push('--pu-scrollbar-thumb', g, col('--pu-scrollbar-thumb'), col(g), 0, 'at rest: findable, quiet');
        push('--pu-scrollbar-thumb-hover', g, col('--pu-scrollbar-thumb-hover'), col(g), 3, 'under the pointer');
        push('--pu-scrollbar-thumb-held', g, col('--pu-scrollbar-thumb-held'), col(g), 3, 'held');
      }

      // Lines, for the record.
      push('--pu-line', '--pu-ground-panel', col('--pu-line'), panel, 0, 'a hairline, decoration');
      push('--pu-line-strong', '--pu-ground', col('--pu-line-strong'), col('--pu-ground'), 0, 'a docked edge, decoration');
    }
  return out;
}

const f2 = (x: number) => x.toFixed(2);

/** The table as markdown: words first (a matrix per theme), then everything else. */
export function table(checks: readonly Check[] = measure()): string {
  const lines: string[] = [];
  const at = (theme: Theme, scope: Scope, ink: string, on: string) =>
    checks.find((k) => k.theme === theme && k.scope === scope && k.ink === ink && k.on === on);
  const short = (n: string) => n.replace(/--pu-/g, '');
  for (const theme of THEMES) {
    lines.push(`**${theme}: words (need 4.5)**`, '');
    lines.push('| on | ink-1 | ink-2 | ink-3 compact | ink-3 comfortable | ink-3 touch |', '|---|---|---|---|---|---|');
    const grounds = checks.filter((k) => k.theme === theme && k.scope === 'compact' && k.ink === '--pu-ink-1' && k.what === 'words');
    for (const g of grounds) {
      const cell = (ink: string, scope: Scope) => {
        const k = at(theme, scope, ink, g.on);
        return k ? f2(k.ratio) + (k.need ? '' : ' (not used)') : '';
      };
      lines.push(
        `| ${short(g.on)} | ${cell('--pu-ink-1', 'compact')} | ${cell('--pu-ink-2', 'compact')} | ${cell('--pu-ink-3', 'compact')} | ${cell('--pu-ink-3', 'comfortable')} | ${cell('--pu-ink-3', 'touch')} |`,
      );
    }
    lines.push('');
  }
  lines.push('**Everything else (compact scope; the same in every scope)**', '');
  lines.push('| theme | ink | on | ratio | need | what |', '|---|---|---|---|---|---|');
  for (const k of checks)
    if (k.scope === 'compact' && !TEXT_INKS.includes(k.ink as (typeof TEXT_INKS)[number]))
      lines.push(`| ${k.theme} | ${short(k.ink)} | ${short(k.on)} | ${f2(k.ratio)} | ${k.need || '—'} | ${k.what} |`);
  return lines.join('\n');
}

/** The accent fills as a browser paints them. */
export function fills(sheets: readonly Sheet[] = loadSheets()): Record<Theme, { fill: string; hover: string }> {
  const one = (theme: Theme) => {
    const map = context(sheets, theme, 'compact');
    return { fill: toHex(colourOf(map, '--pu-accent-fill')), hover: toHex(colourOf(map, '--pu-accent-fill-hover')) };
  };
  return { dark: one('dark'), light: one('light') };
}

export { selectors };

if (import.meta.main) {
  const f = fills();
  console.log(table());
  console.log(`\nAccent fill: dark ${f.dark.fill} (hover ${f.dark.hover}), light ${f.light.fill} (hover ${f.light.hover}).`);
}
