// The command palette, its stylesheet read as text: each scope's measures; where the panel stands and how wide it is; what never
// makes it wider; a row of one line with the fill of a menu's in hand; the second for which a command's place is told; and what is
// kept in a contrast theme. What only a browser shows (the lines that its signs, its icons and its words stand on, what is cut) is
// measured in one.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, blockOf } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const forced = '@media (forced-colors: active)';
/** The declarations of one sheet's rules whose chain of selectors, joined, is `where`; in a media block only if named. */
function reader(file: string) {
  const { blocks } = sheets.find((s) => s.file === `components/${file}.css`)!;
  const at = (where: string, under?: string): Block[] =>
    blocks.filter((b) => {
      const chain = b.path.filter((p) => !p.startsWith('@'));
      const joined = chain.slice(1).reduce((all, p) => all.flatMap((a) => selectors(p).map((s) => s.replaceAll('&', a))), selectors(chain[0] ?? ''));
      return joined.includes(where) && (under ? b.path.includes(under) : !b.path.some((p) => p.startsWith('@media')));
    });
  return (where: string, prop: string, under?: string): string | undefined => at(where, under).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value;
}
const decl = reader('command-palette');

test('every scope sets the measures: 112 px down, a field of 52 px and rows of 34; under a finger 56 and 48', () => {
  const want = { compact: ['112px', '52px', '34px'], comfortable: ['112px', '52px', '34px'], touch: ['16px', '56px', '48px'] } as const;
  for (const [scope, values] of Object.entries(want)) {
    const map = props(blockOf(sheets, PRELUDE[scope as keyof typeof want]));
    assert.deepEqual(['top', 'field', 'row'].map((name) => map.get(`--pu-command-${name}`)), [...values], scope);
  }
  const map = props(blockOf(sheets, PRELUDE.raw));
  assert.deepEqual(['least', 'most-h', 'radius'].map((name) => map.get(`--pu-command-${name}`)), ['640px', '520px', '14px']);
});

test('the panel is as wide as its longest row, 640 px at the least and the window less its margins at the most, and never narrower than it was', () => {
  const { width, min, max } = { width: decl('.pu-command', 'width'), min: decl('.pu-command', 'min-width'), max: decl('.pu-command', 'max-width') };
  assert.deepEqual([width, min, max], ['max-content', 'min(100%, max(var(--pu-command-least), var(--pu-command-grown)))', '100%']);
  assert.equal(decl('.pu-command', '--pu-command-grown'), '0px', 'which the script writes');
  assert.equal(decl('.pu-command', 'max-height'), 'var(--pu-command-most-h)');
  // What says again what is typed, or scrolls by itself, takes the width there is.
  for (const part of ['.pu-command__chips', '.pu-command__none', '.pu-command__trail']) assert.deepEqual([decl(part, 'width'), decl(part, 'min-width')], ['0', '100%'], part);
});

test('it grows from its top, which stands still: nearer the window’s where that is too low for all of it; what is told of a command stands in that place', () => {
  const rows = decl('.pu-command-layer', 'grid-template-rows') ?? '';
  const top = 'clamp(16px, calc(var(--pu-viewport-h) - var(--pu-command-most-h) - 16px), var(--pu-command-top))';
  assert.equal(rows, `${top} minmax(0, auto) minmax(16px, 1fr)`);
  assert.equal(decl('.pu-command__told', 'top'), `calc(var(--pu-safe-top) + ${top})`);
  assert.equal(decl('.pu-command', 'transform-origin'), 'top center');
  // The field and the last line stand; what is between them gives way, and scrolls.
  for (const part of ['.pu-command__find', '.pu-command__chips', '.pu-command__trail']) assert.equal(decl(part, 'flex'), 'none', part);
  assert.deepEqual([decl('.pu-command__rows', 'min-height'), decl('.pu-command__rows', 'overflow'), decl('.pu-command__rows', 'scrollbar-gutter')], ['0', 'hidden auto', 'stable']);
});

test('a row is one line, cut at its end; in hand and pressed it has the fills of a menu’s line; why it is off is read whole under a finger', () => {
  assert.equal(decl('.pu-command__row', 'white-space'), 'nowrap');
  assert.deepEqual([decl('.pu-command__label', 'overflow'), decl('.pu-command__label', 'text-overflow'), decl('.pu-command__label', 'min-width')], ['hidden', 'ellipsis', '0']);
  const menu = reader('menu');
  assert.ok(menu('.pu-menu__line[data-active]', 'background'));
  assert.equal(decl('.pu-command__row[data-marked]', 'background'), menu('.pu-menu__line[data-active]', 'background'));
  assert.equal(decl('.pu-command__row:active:not([aria-disabled], [data-coming])', 'background'), menu('.pu-menu__line:active:not([aria-disabled])', 'background'));
  assert.deepEqual([decl('.pu-command__why', 'white-space'), decl('.pu-command__why', 'overflow-wrap'), decl('.pu-command__why', 'overflow')], ['normal', 'anywhere', undefined]);
});

test('where a command lives is told for as long as the script keeps the line, takes no press and is under whatever the command opens', () => {
  const kept = /const TOLD_MS = (\d+);/.exec(readFileSync(new URL('../react/command-palette.ts', import.meta.url), 'utf8'))?.[1];
  assert.equal(props(blockOf(sheets, PRELUDE.raw)).get('--pu-command-told'), `${kept}ms`);
  assert.equal(decl('.pu-command__told', 'animation'), 'pu-command-told var(--pu-command-told) linear both');
  assert.deepEqual([decl('.pu-command__told', 'pointer-events'), decl('.pu-command__told', 'z-index')], ['none', 'calc(var(--pu-z-modal) - 1)']);
  assert.equal(decl('.pu-command__told', 'animation', '@media (prefers-reduced-motion: reduce)'), 'none');
});

test('in a contrast theme the row in hand, the section it is narrowed to and the letters that are found are still seen', () => {
  assert.equal(decl('.pu-command__row[data-marked]', 'outline', forced), '2px solid Highlight');
  assert.equal(decl('.pu-command__within', 'outline', forced), '1px solid CanvasText');
  assert.equal(decl('.pu-command__letters', 'text-decoration', forced), 'underline');
  assert.equal(decl('.pu-command__row[aria-disabled]', 'color', forced), 'GrayText');
});
