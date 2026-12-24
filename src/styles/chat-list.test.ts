// The chat list's stylesheet read as text: every scope's measures; what is typed and New chat on the same two lines
// wherever the list stands; straight rows with a real line along their top, whose name never moves; the buttons over a row's
// end, on the row's own ground; where the keyboard is seen; and what is left of it all in a sheet and in a contrast theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { arithmetic, blockOf, context, PRELUDE, resolve, SCOPES, type Scope } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const sheetOf = (file: string): Block[] => sheets.find((s) => s.file === `components/${file}.css`)!.blocks;
const blocks = sheetOf('chat-list');
const forced = '@media (forced-colors: active)';
const at = (where: string, under?: string, from = blocks): Block[] => from.filter((b) => selectors(b.prelude).includes(where) && (under ? b.path.includes(under) : !b.path.some((p) => p.startsWith('@media'))));
const decl = (where: string, prop: string, under?: string, from = blocks): string | undefined => at(where, under, from).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value;
const LIST = '.pu-chatlist';
const IN_A_SHEET = '.pu-sheet__body .pu-chatlist';
const ROW = '.pu-chatlist__row';
const ACTS = '.pu-chatlist__acts';
/** The row in hand while the search has the keyboard. */
const HAND = `.pu-chatlist__top:focus-within ~ .pu-chatlist__body ${ROW}[data-hand]`;

/** What a length comes to in a scope, in px, in a list by itself or in one that stands in a sheet. */
const px = (value: string, scope: Scope, inASheet = false): number => {
  const map = new Map(context(sheets, 'dark', scope));
  map.set('--pu-chatlist-side', decl(inASheet ? IN_A_SHEET : LIST, '--pu-chatlist-side')!);
  return arithmetic(resolve(map, value));
};
/** A padding of two values: what it says above and below (or at the start), and at the sides (or at the end). */
const two = (where: string, prop = 'padding'): [string, string] => {
  const [, one, other] = /^(\S+) (.+)$/.exec(decl(where, prop)!)!;
  return [one!, other!];
};

test('every scope sets the measures: rows of 40, 48 and 56 px, a name typed in 16 px letters under a finger', () => {
  const want = { compact: ['40px', '12px'], comfortable: ['48px', '13px'], touch: ['56px', '16px'] } as const;
  for (const scope of SCOPES) {
    const map = props(blockOf(sheets, PRELUDE[scope]));
    assert.deepEqual([map.get('--pu-chatlist-row'), map.get('--pu-chatlist-naming')], [...want[scope]], scope);
    if (scope !== 'touch') assert.equal(map.get('--pu-chatlist-naming'), map.get('--pu-type'), 'as large as the name it stands over');
  }
  assert.equal(decl('.pu-chatlist__naming', 'font-size'), 'var(--pu-chatlist-naming)', 'a phone zooms the page into a field of less than 16');
});

test('the plus and the words of New chat stand under the magnifier and the words of the search, in every scope and in a sheet', () => {
  const search = '.pu-chatlist__search';
  const anew = '.pu-chatlist__new';
  const lines = (scope: Scope, inASheet: boolean): { search: number[]; anew: number[] } => {
    const from = (icon: number, where: string): number[] => [icon, icon + px('var(--pu-icon-sm)', scope) + px(decl(where, 'gap')!, scope)];
    return {
      search: from(px(two('.pu-chatlist__top')[1], scope, inASheet) + px(two(search, 'padding-inline')[0], scope), search),
      anew: from(px(two(anew)[1], scope, inASheet), anew),
    };
  };
  const want = { compact: [[16, 34], [16, 34]], comfortable: [[16, 36], [20, 40]], touch: [[16, 38], [24, 46]] } as const;
  for (const scope of SCOPES)
    for (const inASheet of [false, true]) {
      const { search: over, anew: under } = lines(scope, inASheet);
      const where = `${scope}${inASheet ? ', in a sheet' : ''}`;
      assert.deepEqual(over, [...want[scope][inASheet ? 1 : 0]], `the search, ${where}`);
      assert.deepEqual(under, over, `New chat, ${where}`);
    }
  assert.deepEqual([decl(search, 'height'), decl(anew, 'height')], ['var(--pu-control-md)', 'var(--pu-control-md)'], 'and one is as tall as the other');
});

test('all that a list says of its chats begins on one line, as far from the side as its search does', () => {
  const side = 'var(--pu-chatlist-side)';
  assert.equal(two('.pu-chatlist__top')[1], side);
  for (const where of ['.pu-chatlist__label', '.pu-chatlist__none', ROW]) assert.match(decl(where, 'padding')!, /^\S+ var\(--pu-chatlist-side\) \S+$/, where);
  assert.equal(two('.pu-chatlist__naming', 'padding-inline')[0], side, 'the letters of a name being typed too');
});

test('a row is straight and goes from side to side, its line a real top border, unseen over the first of its group', () => {
  assert.deepEqual([decl(ROW, 'height'), decl(ROW, 'box-sizing')], ['var(--pu-chatlist-row)', 'border-box'], 'and the line takes nothing from its height');
  assert.deepEqual([decl(ROW, 'border-width'), decl(ROW, 'border-style'), decl(ROW, 'border-color')], ['var(--pu-hairline) 0 0', 'solid', 'var(--pu-line)']);
  assert.equal(decl(`${ROW}[data-index="0"]`, 'border-color'), 'transparent', 'its room is kept, so every row is as tall');
  for (const b of blocks.filter((one) => one.prelude.includes('pu-chatlist__row') && !one.prelude.includes('>')))
    for (const d of b.decls) if (/radius/.test(d.prop) && !b.prelude.includes('__mark')) assert.equal(d.value, '0', b.prelude);
  assert.deepEqual([decl(ROW, 'margin'), decl('.pu-chatlist__body', 'padding')], [undefined, undefined], 'nothing beside a row');
});

test('nothing that comes to a row moves its words: the room of a mark is always kept, and no state gives another box', () => {
  const mark = '.pu-chatlist__mark';
  const dot = `${ROW}[data-unread]:not([data-working]) ${mark}::before`;
  const room = Number.parseFloat(decl(mark, 'width')!);
  assert.deepEqual([decl(mark, 'width'), decl(mark, 'height'), decl(mark, 'flex')], ['9px', '9px', 'none'], 'whether there is one or not');
  assert.deepEqual([decl(`${mark} > .pu-spinner`, 'width'), decl(`${mark} > .pu-spinner`, 'height')], ['9px', '9px']);
  assert.deepEqual([decl(dot, 'width'), decl(dot, 'height'), decl(dot, 'border-radius'), decl(dot, 'corner-shape')], ['var(--pu-chatlist-dot)', 'var(--pu-chatlist-dot)', 'var(--pu-radius-round)', 'round']);
  assert.ok(px('var(--pu-chatlist-dot)', 'compact') <= room);
  const moves = /^(display|width|height|min-.*|max-.*|margin.*|padding.*|border|border-width|top|right|bottom|left|translate|transform|scale|font.*|gap)$/;
  const states = /:hover|:active|\[data-hand\]|\[data-open\]|\[aria-current\]|\[data-unread\]|\[data-working\]|\[data-renaming\]/;
  for (const b of blocks.filter((one) => states.test(one.prelude) && !one.prelude.includes('::') && !one.path.includes(forced))) assert.deepEqual(b.decls.filter((d) => moves.test(d.prop)).map((d) => d.prop), [], b.prelude);
});

test('the buttons lie over the row’s end, on its own ground under its own fill; the words fade out before them, either way read', () => {
  assert.deepEqual([decl(ACTS, 'position'), decl(ACTS, 'inset-block'), decl(ACTS, 'inset-inline-end')], ['absolute', '0', '0']);
  const ground = `${ACTS}::before`;
  assert.deepEqual([decl(ground, 'background-color'), decl(ground, 'background-image')], ['var(--pu-chatlist-ground)', 'linear-gradient(var(--pu-chatlist-fill) 0 0)']);
  assert.equal(decl(ROW, 'background-color'), 'var(--pu-chatlist-fill)', 'the very fill the row has');
  assert.equal(decl('@property --pu-chatlist-fill', 'inherits'), 'true');
  assert.match(decl(ROW, 'transition')!, /^--pu-chatlist-fill /, 'so the two change in one step');
  assert.deepEqual([decl(LIST, '--pu-chatlist-ground'), decl('.pu-popover .pu-chatlist', '--pu-chatlist-ground')], ['var(--pu-ground-panel)', 'var(--pu-ground-raised)']);
  // The room it fades in is the one kept free before the first button; at the other side it fades past the row's end.
  assert.equal(two(ACTS, 'padding-inline')[0], 'var(--pu-chatlist-fade)');
  assert.equal(decl(ground, 'inset-inline'), '0 calc(-1 * var(--pu-chatlist-fade))');
  assert.equal(decl(ground, 'mask-image'), 'linear-gradient(to right, transparent, #000 var(--pu-chatlist-fade), #000 calc(100% - var(--pu-chatlist-fade)), transparent)');
  assert.equal(decl(ROW, 'overflow'), 'clip');
});

test('they are there under the pointer, with their menu open, and on the chat in hand while the search has the keyboard', () => {
  assert.deepEqual([decl(ACTS, 'visibility'), decl(ACTS, 'opacity')], ['hidden', '0'], 'and not pressed where they are not seen');
  const shown = blocks.filter((b) => b.prelude.endsWith(`> ${ACTS}`) || b.prelude.includes(`> ${ACTS},`));
  assert.deepEqual(shown.map((b) => [b.prelude.replace(/\s+/g, ' '), ...b.decls.map((d) => `${d.prop}: ${d.value}`)]), [[`${ROW}:is(:hover, [data-open]) > ${ACTS}, ${HAND} > ${ACTS}`, 'visibility: visible', 'opacity: 1']]);
});

test('what takes a chat away stands apart from what does not: 6 px, a line, 6 px', () => {
  const last = '.pu-chatlist__act + .pu-chatlist__act[data-act="delete"]';
  const gap = Number.parseFloat(decl(ACTS, 'gap')!);
  const apart = gap + Number.parseFloat(decl(last, 'margin-inline-start')!);
  const line = -Number.parseFloat(decl(`${last}::before`, 'inset-inline-start')!);
  const wide = Number.parseFloat(decl(`${last}::before`, 'width')!);
  assert.deepEqual([line - wide, wide, apart - line], [6, 1, 6]);
});

test('the keyboard is seen in one place: on the search, or on the chat in hand, over its buttons', () => {
  const search = '.pu-chatlist__search:focus-within';
  assert.equal(decl(search, 'box-shadow'), 'var(--pu-focus-ring)');
  assert.equal(decl(`.pu-chatlist[data-in-hand] ${search}`, 'box-shadow'), 'none');
  assert.equal(decl('.pu-chatlist[data-in-hand] .pu-chatlist__field', 'caret-color'), 'transparent');
  const ring = `${HAND}::after`;
  assert.deepEqual([decl(ring, 'position'), decl(ring, 'inset'), decl(ring, 'box-shadow'), decl(ring, 'pointer-events')], ['absolute', '0', 'var(--pu-focus-ring)', 'none']);
  assert.ok(blocks.every((b) => !b.decls.some((d) => d.prop === 'z-index') || !b.prelude.includes('__acts')), 'what is after the buttons in a row lies over them');
});

test('the current one has the chosen fill also under a pointer, and a press on a button is not one on its row', () => {
  assert.equal(decl(`${ROW}[aria-current]`, '--pu-chatlist-fill'), 'var(--pu-fill-chosen)');
  assert.equal(decl(`${ROW}[aria-current]:is(:hover, [data-open])`, '--pu-chatlist-fill'), 'var(--pu-fill-chosen)');
  assert.equal(decl(`${ROW}:not([data-coming]):is(:hover, [data-open])`, '--pu-chatlist-fill'), 'var(--pu-well)');
  assert.equal(decl(`${ROW}:not([data-coming]):active:not(:has(.pu-chatlist__act:active))`, '--pu-chatlist-fill'), 'var(--pu-press)');
  const order = [`${ROW}:not([data-coming]):is(:hover, [data-open])`, `${ROW}[aria-current]`, `${ROW}:not([data-coming]):active:not(:has(.pu-chatlist__act:active))`].map((where) => blocks.indexOf(at(where)[0]!));
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'hovered, then current, then pressed');
});

test('a name is typed over its row, which keeps its height: the words under it are hidden and hold their room', () => {
  const naming = '.pu-chatlist__naming';
  assert.deepEqual([decl(naming, 'position'), decl(naming, 'z-index'), decl(naming, 'align-items')], ['absolute', 'var(--pu-z-raised)', 'center']);
  assert.equal(decl(`${ROW}[data-renaming] > :is(.pu-chatlist__first, .pu-chatlist__meta)`, 'visibility'), 'hidden');
  for (const scope of SCOPES) assert.ok(px(decl(naming, '--pu-layerrow-h')!, scope) < px('var(--pu-chatlist-row)', scope), `it is in the row, ${scope}`);
});

test('in a sheet the sheet scrolls: the search stays at its top, and rows go from side to side of it', () => {
  const [top, side] = /^(\S+) (\S+) /.exec(decl('.pu-sheet__body', 'padding', undefined, sheetOf('sheet'))!)!.slice(1);
  assert.deepEqual([side, decl(IN_A_SHEET, '--pu-chatlist-side'), decl(IN_A_SHEET, 'margin-inline')], ['var(--pu-edge)', side, `calc(-1 * ${side})`], 'over the very room the sheet keeps at its sides');
  const search = `.pu-sheet__body .pu-chatlist__top`;
  for (const prop of ['top', 'margin-top']) for (const scope of SCOPES) assert.equal(px(decl(search, prop)!, scope), -Number.parseFloat(top!), `${prop}, ${scope}: over the room it keeps under its head`);
  assert.deepEqual([decl(search, 'position'), decl(search, 'background')], ['sticky', 'var(--pu-ground-sheet)']);
  assert.ok(px(decl(search, 'z-index')!, 'touch') > px(decl('.pu-chatlist__naming', 'z-index')!, 'touch'), 'also over a name being typed');
  assert.deepEqual([decl('.pu-sheet__body .pu-chatlist__body', 'overflow'), decl(IN_A_SHEET, 'max-height')], ['visible', 'none']);
});

test('in a contrast theme the current one is told by the theme’s own colours, its words and its dot on them', () => {
  const current = `${ROW}[aria-current]`;
  const dot = `[data-unread]:not([data-working]) .pu-chatlist__mark::before`;
  assert.deepEqual([decl(current, 'background-color', forced), decl(current, 'color', forced), decl(current, 'forced-color-adjust', forced)], ['Highlight', 'HighlightText', 'none']);
  assert.equal(decl(`${current} :is(.pu-chatlist__meta, .pu-spinner)`, 'color', forced), 'HighlightText');
  assert.deepEqual([decl(`${ROW}${dot}`, 'background-color', forced), decl(`${current}${dot}`, 'background-color', forced)], ['Highlight', 'HighlightText']);
  assert.equal(decl(`${HAND}::after`, 'border', forced), '2px solid CanvasText');
  assert.equal(decl('.pu-chatlist__search:focus-within', 'outline', forced), '2px solid Highlight');
  assert.equal(decl('.pu-chatlist[data-in-hand] .pu-chatlist__search:focus-within', 'outline', forced), 'none');
});
