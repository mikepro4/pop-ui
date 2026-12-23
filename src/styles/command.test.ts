// The command palette, its stylesheet read as text: each scope's measures; where the panel stands and how wide it is; what never
// makes it wider; a row of one line with the fill of a menu's in hand; the second for which a command's place is told; and what is
// kept in a contrast theme. What only a browser shows (the lines that its signs, its icons and its words stand on, what is cut) is
// measured in one.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, SCOPES, THEMES, blockOf, colourOf, context } from '../../scripts/styles/contrast.ts';
import { contrast, over } from '../../scripts/styles/colour.ts';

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
const script = readFileSync(new URL('../react/command-palette.ts', import.meta.url), 'utf8');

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
  // The field stands; the list gives way, and scrolls.
  for (const part of ['.pu-command__find', '.pu-command__chips', '.pu-command__trail']) assert.equal(decl(part, 'flex'), 'none', part);
  assert.deepEqual([decl('.pu-command__list', 'min-height'), decl('.pu-command__list', 'overflow'), decl('.pu-command__list', 'scrollbar-gutter')], ['0', 'hidden auto', 'stable']);
});

test('the line that is always last stands at the foot of the list, on the ground of what holds it: the rows go under it', () => {
  assert.deepEqual([decl('.pu-command__trail', 'position'), decl('.pu-command__trail', 'bottom')], ['sticky', '0']);
  // (What a sticky box stands over is seen through a ground that lets it through, or that is another's.)
  for (const [part, file, on] of [['.pu-command__trail', 'dialog', '.pu-dialog'], ['.pu-command-sheet .pu-command__trail', 'sheet', '.pu-sheet']] as const) {
    assert.ok(reader(file)(on, 'background'), on);
    assert.equal(decl(part, 'background-color'), reader(file)(on, 'background'), part);
  }
  for (const theme of THEMES) for (const scope of SCOPES) for (const name of ['--pu-ground-raised', '--pu-ground-sheet']) assert.equal(colourOf(context(sheets, theme, scope), name).a, 1, `${name}, ${theme}, ${scope}`);
  // However few the rows are, a full sheet has it at its foot.
  assert.equal(decl('.pu-command__rows', 'flex'), '1 0 auto');
});

test('its line goes from edge to edge: beside it too, where a bar takes room and what is in the list ends before the panel does', () => {
  const list = '.pu-command__list:has(> .pu-command__trail)';
  const line = 'linear-gradient(var(--pu-line), var(--pu-line))';
  for (const part of ['.pu-command__trail', list]) assert.deepEqual(['image', 'size', 'repeat'].map((name) => decl(part, `background-${name}`)), [line, '100% var(--pu-hairline)', 'no-repeat'], part);
  // As high over the foot as the last line is tall: a row, with the room round it.
  assert.deepEqual([decl('.pu-command__row', 'min-height'), decl('.pu-command__trail', 'padding')], ['var(--pu-command-row)', 'var(--pu-command-inset)']);
  assert.equal(decl(list, 'background-position'), '0 calc(100% - var(--pu-command-row) - 2 * var(--pu-command-inset) + var(--pu-hairline))');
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

test('the names stand on one line: one with no icon of its own under the others; the tick stands by the name it is of', () => {
  const icon = decl('.pu-command__icon', 'width');
  const [start, gap] = [decl('.pu-command__row', 'padding-inline'), decl('.pu-command__row', 'gap')];
  assert.deepEqual([icon, start, gap], ['var(--pu-command-icon)', '8px', '10px']);
  assert.equal(decl('.pu-command__all[data-icons] .pu-command__row:not(:has(> .pu-command__icon))', 'padding-inline-start'), 'calc(var(--pu-command-icon) + 18px)');
  const ticked = '.pu-command__row[aria-checked="true"] > :is(.pu-command__label, .pu-command__text)';
  assert.deepEqual([decl(ticked, 'flex-grow'), decl('.pu-command__tick', 'margin-inline-end')], ['0', 'auto']);
});

test('where there is too little room, where it lives gives way first, down to a quarter of the row; then the name; its keys never', () => {
  // The least width that a flexed box has by itself is the smaller of its width and its words'.
  assert.deepEqual([decl('.pu-command__where', 'flex'), decl('.pu-command__where', 'width'), decl('.pu-command__where', 'min-width'), decl('.pu-command__where', 'overflow')], ['0 1000000 max-content', '25%', undefined, undefined]);
  assert.deepEqual([decl('.pu-command__where > bdi', 'display'), decl('.pu-command__where > bdi', 'overflow'), decl('.pu-command__where > bdi', 'text-overflow')], ['block', 'hidden', 'ellipsis']);
  assert.deepEqual([decl('.pu-command__label', 'flex'), decl('.pu-command__text', 'flex'), decl('.pu-command__keys', 'flex')], ['1 1 auto', '1 1 auto', 'none']);
  const name = '.pu-command-sheet .pu-command__rows .pu-command__label';
  assert.deepEqual(['white-space', '-webkit-line-clamp', 'overflow-wrap'].map((prop) => decl(name, prop)), ['normal', '3', 'anywhere'], 'under a finger a name goes on to other lines before it is cut');
});

test('the letters found beside a name read on their mark, in the row in hand too: in the second ink, and in the disabled one where it is off', () => {
  const quiet = '.pu-command__where .pu-command__letters';
  assert.equal(decl(quiet, 'color'), 'var(--pu-ink-2)');
  assert.equal(decl('.pu-command__row[aria-disabled] :is(.pu-command__icon, .pu-command__tick, .pu-command__where, .pu-command__letters, .pu-key-tile)', 'color'), 'var(--pu-ink-off)');
  for (const theme of THEMES)
    for (const scope of SCOPES) {
      const map = context(sheets, theme, scope);
      const of = (name: string) => colourOf(map, name);
      const mark = [decl('.pu-command__row[data-marked]', 'background'), decl('.pu-command__letters', 'background')].reduce((ground, fill) => over(of(/--[\w-]+/.exec(fill!)![0]), ground), of('--pu-ground-raised'));
      assert.ok(contrast(over(of('--pu-ink-2'), mark), mark) >= 4.5, `${theme}, ${scope}`);
    }
});

test('what is written in the direction of its own words leaves no room to one side of it: in a page of the other direction that would be the other side', () => {
  const drawn = [...script.matchAll(/className: '(pu-command\w*)'[^\n{}]*dir: 'auto'/g)].map((match) => match[1]!);
  for (const part of ['pu-command__label', 'pu-command__within', 'pu-command__title', 'pu-command__why']) assert.ok(drawn.includes(part), part);
  const { blocks } = sheets.find((s) => s.file === 'components/command-palette.css')!;
  for (const { path, decls } of blocks) {
    const last = path.at(-1)!;
    if (!drawn.some((part) => selectors(last).some((one) => one.endsWith(`.${part}`)))) continue;
    for (const { prop, value } of decls) {
      assert.ok(!/^(?:margin|padding|inset)-inline-(?:start|end)$/.test(prop), `${last}: ${prop}`);
      if (/^(?:margin|padding|inset)-inline$/.test(prop)) assert.ok(!/ (?![^(]*\))/.test(value), `${last}: ${prop}: ${value}`);
    }
  }
});

test('what has scrolled up under the chips goes under a line; the row in hand keeps the room round the rows, which the script keeps as it scrolls', () => {
  assert.equal(decl('.pu-command__chips + .pu-command__list[data-scrolled]', 'box-shadow'), '0 calc(-1 * var(--pu-hairline)) 0 var(--pu-line)');
  assert.equal(decl('.pu-command__list', 'box-shadow'), undefined);
  assert.equal(decl('.pu-command__rows', 'padding'), '0 var(--pu-command-inset) var(--pu-command-inset)');
  assert.equal(decl('.pu-command__all', '--pu-command-inset'), `${/const INSET = (\d+);/.exec(script)?.[1]}px`);
});

test('a row still to come has its room at once, and its bar only when the answer takes a moment: a quick one flashes nothing', () => {
  assert.equal(props(blockOf(sheets, PRELUDE.raw)).get('--pu-command-wait'), '120ms');
  assert.equal(decl('.pu-command__row[data-coming]', 'animation'), 'pu-command-coming 0s linear var(--pu-command-wait) backwards');
  const { blocks } = sheets.find((s) => s.file === 'components/command-palette.css')!;
  const steps = blocks.filter((b) => b.path.includes('@keyframes pu-command-coming')).map((b) => [b.path.at(-1), b.decls.map((d) => `${d.prop}: ${d.value}`).join()]);
  assert.deepEqual(steps, [['from', 'opacity: 0']]);
});

test('where a command lives is told for as long as the script keeps the line, takes no press and is under whatever the command opens', () => {
  const kept = /const TOLD_MS = (\d+);/.exec(script)?.[1];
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
  // Neither a shadow nor a gradient is drawn there: the lines at the field and at the last row are boxes of the system's ink.
  for (const [part, edge, other] of [['.pu-command__find', 'bottom', undefined], ['.pu-command__trail', 'top', 'auto']] as const) {
    assert.equal(decl(part, 'position', forced) ?? decl(part, 'position'), part === '.pu-command__find' ? 'relative' : 'sticky', part);
    const line = (prop: string): string | undefined => decl(`${part}::after`, prop, forced);
    assert.deepEqual([line('background'), line('height'), line('inset-inline'), line(edge)], ['CanvasText', '1px', '0', '0'], part);
    if (other) assert.equal(line('bottom'), other, part);
  }
});
