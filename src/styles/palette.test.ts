// A palette's stylesheet read as text: every scope's measures; straight rows with a real line along their top, that keep
// their room as they are hovered; a code that goes whole where there is no room for it; the ring of the one in hand; where a
// carried one lands; and what is left of it all with less motion and in a contrast theme. What only a browser shows (what
// stands in the middle of what, what is cut) is measured in one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, blockOf } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const { blocks } = sheets.find((sheet) => sheet.file === 'components/palette.css')!;
const forced = '@media (forced-colors: active)';
const still = '@media (prefers-reduced-motion: reduce)';
/** The declarations of the rules whose chain of selectors, joined, is `where`; in a media block only if named. */
const at = (where: string, under?: string): Block[] =>
  blocks.filter((b) => {
    const chain = b.path.filter((p) => !p.startsWith('@'));
    const joined = chain.slice(1).reduce((all, p) => all.flatMap((a) => selectors(p).map((s) => s.replaceAll('&', a))), selectors(chain[0] ?? ''));
    return joined.includes(where) && (under ? b.path.includes(under) : !b.path.some((p) => p.startsWith('@media')));
  });
const all = (where: string, prop: string, under?: string): string[] => at(where, under).flatMap((b) => b.decls).filter((d) => d.prop === prop).map((d) => d.value);
const decl = (where: string, prop: string, under?: string): string | undefined => all(where, prop, under).at(-1);
const ROW = '.pu-palette__row';

test('every scope sets the measures: rows of 28, 32 and 52 px, swatches of 16, 20 and 24, a name typed in 16 px letters under a finger', () => {
  const names = ['--pu-palette-row', '--pu-palette-swatch', '--pu-palette-naming', '--pu-palette-compact-gap'];
  const want = { compact: ['28px', '16px', '12px', '6px'], comfortable: ['32px', '20px', '13px', '6px'], touch: ['52px', '24px', '16px', '8px'] } as const;
  for (const [scope, values] of Object.entries(want)) {
    const map = props(blockOf(sheets, PRELUDE[scope as keyof typeof want]));
    assert.deepEqual(names.map((name) => map.get(name)), [...values], scope);
    if (scope !== 'touch') assert.equal(map.get('--pu-palette-naming'), map.get('--pu-type'), 'as large as the name it stands over');
  }
  assert.equal(decl('.pu-palette__naming', 'font-size'), 'var(--pu-palette-naming)', 'a phone zooms the page into a field of less than 16');
});

test('a row is straight, its line a real top border with the row’s height round it, unseen over the first of each group', () => {
  assert.deepEqual([decl(ROW, 'border-width'), decl(ROW, 'border-color'), decl(ROW, 'box-sizing'), decl(ROW, 'block-size')], ['var(--pu-hairline) 0 0', 'var(--pu-line)', 'border-box', 'var(--pu-palette-row)']);
  for (const first of [`${ROW}:first-child`, `.pu-palette__head + ${ROW}`]) assert.equal(decl(first, 'border-color'), 'transparent', first);
  for (const b of blocks.filter((x) => x.path.some((p) => p.includes('pu-palette__row') && !p.includes('>'))))
    for (const d of b.decls) if (/radius/.test(d.prop)) assert.equal(d.value, '0', b.path.join(' '));
});

test('the ⋯ keeps its room: seen with the pointer on its row, always under a finger, and as long as its menu is open', () => {
  assert.equal(decl('.pu-palette__more', 'opacity'), 'var(--pu-listitem-acts)');
  assert.equal(decl(`${ROW}:hover:where(:not([data-settling])) > .pu-palette__more`, 'opacity'), '1');
  assert.equal(decl('.pu-palette__more[data-open]', 'opacity'), '1');
  assert.equal(decl('.pu-palette__more', 'grid-column'), '4', 'at the end, also where nothing is used');
  for (const b of blocks) assert.ok(!b.decls.some((d) => d.prop === 'display' && d.value === 'none') || b.prelude.includes('[hidden]'), b.path.join(' '));
});

test('where there is no room for a code beside its name it goes whole, under the line, and the name has all of it', () => {
  const words = '.pu-palette__words';
  assert.deepEqual([decl(words, 'flex-wrap'), decl(words, 'overflow'), decl(words, 'align-self')], ['wrap', 'hidden', 'stretch']);
  assert.deepEqual([decl(`${words}::before`, 'block-size'), decl(`${words}::before`, 'content')], ['100%', '""'], 'the first line is as tall as the row, so the second is out of it');
  assert.equal(decl('.pu-palette__code', 'flex'), 'none');
  assert.equal(decl('.pu-palette__name', 'flex'), '1 1 min(4.2em, 100%)');
  assert.equal(decl('.pu-palette__name', 'text-overflow'), 'ellipsis');
});

test('a name and a code stand at the page’s own start whichever way they are read, in a browser of either spelling', () => {
  for (const part of ['.pu-palette__head', '.pu-palette__name', '.pu-palette__code']) assert.deepEqual(all(part, 'text-align'), ['-webkit-match-parent', 'match-parent'], part);
  // The room between the two is the line's: a margin of either would stand on the side its own words begin at.
  assert.equal(decl('.pu-palette__words', 'column-gap'), 'var(--pu-space-2)');
  assert.equal(decl('.pu-palette__words::before', 'margin-inline-end'), 'calc(-1 * var(--pu-space-2))', 'none before the name');
  for (const part of ['.pu-palette__name', '.pu-palette__code']) for (const b of at(part)) assert.ok(!b.decls.some((d) => /^margin/.test(d.prop)), part);
});

test('the one in hand has the accent’s soft fill in every state, and the ring while the list has the keyboard, never while it is carried', () => {
  for (const state of ['[data-hand]', '[data-hand]:is(:hover, :active)']) assert.equal(decl(`${ROW}${state}`, 'background'), 'var(--pu-accent-soft)', state);
  const ringed = blocks.filter((b) => b.decls.some((d) => d.value === 'var(--pu-focus-ring)'));
  assert.deepEqual(ringed.map((b) => b.prelude), ['.pu-palette__list:focus-visible .pu-palette__row[data-hand]:not([data-dragging])']);
  assert.equal(decl('.pu-palette__list:focus-visible', 'box-shadow'), 'none', 'the list itself has none');
});

test('a swipe over the list is the page’s up and down, before a hold that lifts; over the swatches, where nothing is carried, any way', () => {
  assert.deepEqual([decl('.pu-palette__list', 'touch-action'), decl(ROW, 'touch-action')], ['pan-y', 'pan-y']);
  assert.equal(decl('.pu-palette[data-layout="compact"] > .pu-palette__list', 'touch-action'), 'manipulation');
  assert.equal(decl('.pu-palette__swatch', 'touch-action'), undefined);
});

test('a carried one lands on a straight line of the accent across the whole width, the rows either side of it a little apart', () => {
  const line = '.pu-palette__drop';
  assert.deepEqual([decl(line, 'inset-inline'), decl(line, 'block-size'), decl(line, 'border-radius')], ['0', 'var(--pu-listitem-drop)', '0']);
  assert.match(decl(line, 'box-shadow') ?? '', /^inset 0 0 0 .* var\(--pu-accent\)$/);
  assert.deepEqual([decl(`${ROW}[data-aside="up"]`, 'translate'), decl(`${ROW}[data-aside="down"]`, 'translate')], ['0 -3px', '0 3px']);
  assert.equal(decl(`${ROW}[data-dragging]`, 'box-shadow'), 'var(--pu-shadow-float)');
  assert.equal(decl(`${ROW}[data-aside]`, 'translate', still), 'none', 'with less motion they stay');
});

test('let go, it is over the others on a ground nothing shows through, its shadow gone with the hand; none on its way is lit by a pointer that stands still', () => {
  assert.deepEqual(['z-index', 'background', 'box-shadow', 'transition'].map((prop) => decl(`${ROW}[data-settling="held"]`, prop)), ['var(--pu-z-raised)', 'var(--pu-ground-raised)', undefined, 'none']);
  assert.deepEqual([decl(`${ROW}:hover:where(:not([data-settling]))`, 'background'), decl(`${ROW}:hover`, 'background')], ['var(--pu-well)', undefined]);
});

test('what stands over the rows does: the carried one, and the field a name is typed in, with no name seen under it', () => {
  assert.equal(decl(`${ROW}[data-dragging]`, 'z-index'), 'var(--pu-z-raised)');
  assert.deepEqual([decl('.pu-palette__naming', 'position'), decl('.pu-palette__naming', 'z-index')], ['absolute', 'var(--pu-z-raised)']);
  assert.equal(decl(`${ROW}[data-over="name"] .pu-palette__name`, 'visibility'), 'hidden');
});

test('all codes are as wide as the longest there may be: six figures, or eight where one has an opacity', () => {
  assert.equal(decl('.pu-palette__code', 'min-inline-size'), '5em');
  assert.equal(decl('.pu-palette__list[data-clear] .pu-palette__code', 'min-inline-size'), '6.2em');
});

test('a hold selects nothing and shows no callout, and a swipe before it scrolls; swatches never touch', () => {
  for (const held of [ROW, '.pu-palette__swatch']) assert.deepEqual([decl(held, 'user-select'), decl(held, '-webkit-user-select'), decl(held, '-webkit-touch-callout')], ['none', 'none', 'none'], held);
  const compact = '.pu-palette[data-layout="compact"]';
  assert.equal(decl(compact, '--pu-palette-press'), 'calc(var(--pu-swatch-size) + var(--pu-palette-compact-gap) - 2px)');
  assert.deepEqual([decl(compact, 'gap'), decl(`${compact} > .pu-palette__list`, 'gap')], ['2px', '2px']);
  assert.deepEqual([decl('.pu-palette__swatch', 'inline-size'), decl('.pu-palette__swatch', 'block-size')], ['var(--pu-palette-press)', 'var(--pu-palette-press)']);
});

test('in a contrast theme the one in hand, the one the keyboard is on, the carried one and the line each have a mark', () => {
  assert.equal(decl(`${ROW}[data-hand]`, 'outline', forced), '2px solid Highlight');
  assert.equal(decl(`.pu-palette__list:focus-visible ${ROW}[data-hand]:not([data-dragging])`, 'outline-width', forced), '4px');
  assert.equal(decl(`${ROW}[data-dragging]`, 'outline', forced), '2px dashed Highlight');
  assert.equal(decl('.pu-palette__drop', 'background', forced), 'Highlight');
  const ring = '.pu-palette__list:focus-visible .pu-palette__swatch[data-hand] > .pu-swatch > .pu-swatch__shape::after';
  assert.deepEqual([decl(ring, '--pu-swatch-ring', forced), decl(ring, 'border-color', forced), decl(ring, 'border-color')], ['3px', 'Highlight', 'var(--pu-accent)']);
  assert.equal(decl(`${ROW}:first-child`, 'border-color', forced), 'Canvas', 'a transparent line is drawn there');
});
