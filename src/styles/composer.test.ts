// The Composer's stylesheet read as text: every scope's measures; one place and one size for Send whatever it is; a field
// of one line to its most, and of 16 px under a finger; targets of 44 px that stay 8 apart; a folded form that is nothing
// but what shows and what does not; a list under a slash with Add's own measures; an indicator for every state in a
// contrast theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { arithmetic, blockOf, context, PRELUDE, resolve, type Scope } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const blocks = sheets.find((s) => s.file === 'components/composer.css')!.blocks;
const forced = '@media (forced-colors: active)';
/** The declarations of every block that has `where` among its selectors, outside a media query or in the one named. */
const at = (where: string, under?: string): Block[] => blocks.filter((b) => selectors(b.prelude).includes(where) && (under ? b.path.includes(under) : !b.path.some((p) => p.startsWith('@media'))));
const decl = (where: string, prop: string, under?: string): string | undefined => at(where, under).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value;
const scope = (name: 'compact' | 'comfortable' | 'touch'): ((token: string) => number) => {
  const map = props(blockOf(sheets, PRELUDE[name]));
  return (token) => parseFloat(map.get(token) ?? 'NaN');
};

/** A length of the composer's worked out (px): in a scope, with so much of the window seen over a keyboard. */
function worked(value: string, name: Scope, seen: number): number {
  const known = context(sheets, 'dark', name);
  for (const [token, own] of props(at('.pu-composer')[0]!)) known.set(token, own);
  known.set('--pu-above-keyboard-seen', `${seen}px`);
  let left = resolve(known, value).replaceAll('px', '');
  const inner = /(min|max|calc|)\(([^()]*)\)/;
  for (let m = inner.exec(left); m; m = inner.exec(left)) {
    const all = m[2]!.split(',').map(arithmetic);
    left = left.replace(m[0], String(m[1] === 'max' ? Math.max(...all) : Math.min(...all)));
  }
  return arithmetic(left);
}

test('every scope sets the measures; under a finger every target is 44 px and the field 16, so that no browser zooms to it', () => {
  const names = ['type', 'pad', 'pad-inline', 'send', 'stop', 'chip', 'line', 'folded'].map((n) => `--pu-composer-${n}`);
  const want = {
    compact: ['12.5px', '9px 6px', '10px 8px', '28px', '18px', '24px', '32px', '40px'],
    comfortable: ['14px', '11px 8px', '12px 8px', '36px', '24px', '32px', '40px', '48px'],
    touch: ['16px', '12px 8px', '16px 8px', '44px', '28px', '36px', '44px', '56px'],
  } as const;
  for (const [name, values] of Object.entries(want)) {
    const map = props(blockOf(sheets, PRELUDE[name as keyof typeof want]));
    assert.deepEqual(names.map((n) => map.get(n)), [...values], name);
  }
  const touch = scope('touch');
  assert.ok(touch('--pu-composer-send') >= touch('--pu-target') && touch('--pu-composer-type') >= 16);
});

test('Send has one place and one size whatever it is: only its fill, its ink and its icon change; a true circle, which gives more than a pill', () => {
  const send = '.pu-composer__send';
  assert.deepEqual([decl(send, 'width'), decl(send, 'height'), decl(send, 'flex'), decl(send, 'corner-shape')], ['var(--pu-composer-send)', 'var(--pu-composer-send)', 'none', 'round']);
  for (const b of blocks.filter((x) => x.prelude.includes('pu-composer__send') && x.prelude !== send && !x.path.includes(forced)))
    for (const d of b.decls)
      if (b.prelude.includes('__sign')) assert.ok(['width', 'height'].includes(d.prop), b.prelude);
      else assert.ok(['background', 'color', 'scale'].includes(d.prop), `${b.prelude} sets ${d.prop}`);
  assert.equal(decl(`${send}:active:not([data-off])`, 'scale'), 'var(--pu-press-scale)');
  assert.match(decl(send, '--pu-press-scale') ?? '', /2 \* var\(--pu-scope-press-give\) \* var\(--pu-motion\)/);
  // The box grows upward: what is under the field is its foot, and Send stands at the end of it.
  assert.deepEqual([decl('.pu-composer__row', 'align-items'), decl('.pu-composer__row', 'justify-content')], ['flex-end', 'flex-end']);
});

test('under the field the tools have the room they need, who answers what is left of it, down to its least, and only then do tools go to a second line; none is narrower than what is in it', () => {
  const [side, end] = ['.pu-composer__side', '.pu-composer__end'];
  // (A share of the shrinking, however small, takes a part of a pixel from the tools: that puts them in two lines.)
  assert.deepEqual([decl(end, 'flex'), decl(end, 'min-width'), decl(end, 'justify-content')], ['1 1 0', 'min-content', 'flex-end']);
  assert.deepEqual([decl(side, 'flex'), decl(side, 'min-width'), decl(side, 'flex-wrap')], [undefined, 'min-content', 'wrap']);
});

test('the lines over the box begin where the field’s text does, and a reason that has no button ends there as well', () => {
  const inline = 'var(--pu-composer-pad-inline)';
  const [line, held] = ['.pu-composer__line', '.pu-composer__held'];
  assert.deepEqual([decl('.pu-composer__box', 'padding-inline'), decl(line, 'padding-inline'), decl(line, 'padding-inline-end')], [inline, inline, 'var(--pu-composer-line-pad)']);
  assert.deepEqual([decl(held, 'padding-inline'), decl(`${held}:not(:has(> .pu-button))`, 'padding-inline')], [undefined, inline]);
});

test('a button that would leave the reason a few letters a line stands under it, at the line’s end', () => {
  assert.deepEqual([decl('.pu-composer__held', 'flex-wrap'), decl('.pu-composer__held', 'justify-content')], ['wrap', 'flex-end']);
  assert.deepEqual([decl('.pu-composer__words', 'flex'), decl('.pu-composer__held > .pu-composer__words', 'flex-basis')], ['1 1 0', 'min(100%, 11em)']);
  assert.equal(decl('.pu-composer__line', 'flex-wrap'), undefined, 'what waits is one line');
});

test('the field: a line with nothing in it, as tall as its text up to its lines, and then it scrolls', () => {
  const field = '.pu-composer__input';
  assert.equal(decl(field, 'height'), 'var(--pu-composer-leading)');
  const most = (name: Scope, seen: number): number => worked(decl(field, 'max-height')!, name, seen);
  assert.deepEqual([most('compact', 700), most('comfortable', 700), most('touch', 700)], [6 * 18.75, 6 * 21, 6 * 24], 'six lines');
  assert.equal(most('touch', 380), 6 * 24, 'over the keyboard of a small phone too');
  assert.equal(decl(field, 'overflow'), 'hidden auto');
  assert.equal(decl(field, 'user-select'), 'text');
  assert.equal(decl(`${field}::placeholder`, 'white-space'), 'nowrap', 'a placeholder is one line, however narrow the field');
  const grows = blocks.filter((b) => b.decls.some((d) => d.prop === 'field-sizing' && d.value === 'content'));
  assert.deepEqual(grows.map((b) => b.prelude), [`${field}:not(:placeholder-shown)`], 'by the browser, where it can, and never by its placeholder');
});

test('the ring of the keyboard is the box’s, and the field has none of its own', () => {
  assert.equal(decl('.pu-composer__box:has(> .pu-composer__input:focus)', 'box-shadow'), 'var(--pu-focus-ring)');
  assert.deepEqual([decl('.pu-composer__input:is(:focus, :focus-visible)', 'box-shadow'), decl('.pu-composer__input:is(:focus, :focus-visible)', 'outline')], ['none', 'none']);
});

test('a chip’s × is pressed from 44 px under a finger, and two of them, on one row or two, stay 8 px apart', () => {
  assert.match(decl('.pu-composer__chip > .pu-iconbutton::before', 'inset') ?? '', /var\(--pu-target\)/);
  const { chip, target, tool } = ((n) => ({ chip: n('--pu-composer-chip'), target: n('--pu-target'), tool: n('--pu-tool-gap') }))(scope('touch'));
  assert.equal(decl('.pu-composer__chips', 'gap'), 'max(4px, var(--pu-tool-gap) + var(--pu-target) - var(--pu-composer-chip)) max(4px, var(--pu-tool-gap))');
  assert.equal(chip + Math.max(4, tool + target - chip) - target, 8);
  assert.equal(decl('.pu-composer__name', 'text-overflow'), 'ellipsis');
});

test('why nothing is sent is read whole; what waits is one line each, and more than four of them scroll', () => {
  assert.deepEqual([decl('.pu-composer__held > .pu-composer__words', 'white-space'), decl('.pu-composer__held > .pu-composer__words', 'overflow')], ['normal', 'visible']);
  assert.deepEqual([decl('.pu-composer__words', 'white-space'), decl('.pu-composer__words', 'text-overflow')], ['nowrap', 'ellipsis']);
  const many = '.pu-composer__waiting';
  assert.equal(decl(many, 'overflow-y'), 'auto');
  const most = (name: Scope, seen: number): number => worked(decl(many, 'max-height')!, name, seen);
  assert.deepEqual([most('compact', 700), most('comfortable', 700), most('touch', 420)], [4 * 32 + 3 * 4 + 4, 4 * 40 + 3 * 4 + 4, 4 * 44 + 3 * 8 + 4], 'four lines, what parts them, and its own 4 px');
  // These a new line comes up from: a list with nothing to scroll has no bar for a moment.
  assert.deepEqual([decl(many, 'padding-block-end'), decl(many, 'margin-block-end')], ['4px', '-4px']);
  assert.ok(blocks.some((b) => b.path.some((p) => p.startsWith('@keyframes pu-composer-in')) && b.decls.some((d) => d.prop === 'translate' && d.value === '0 4px')));
});

test('a phone on its side: over its keyboard the field and what waits are as low as they can be, so that Send is seen', () => {
  assert.equal(decl('.pu-composer', 'padding-block-end'), 'var(--pu-above-keyboard)', 'what it is lifted by is room of its own, under the box');
  const field = (seen: number): number => worked(decl('.pu-composer__input', 'max-height')!, 'touch', seen);
  const waits = (seen: number): number => worked(decl('.pu-composer__waiting', 'max-height')!, 'touch', seen);
  // The box without its field: its room above and under (12, 8), what parts its rows (8) and Send (44); 8 px to the keyboard.
  const rest = 12 + 8 + 8 + 44 + 8;
  for (const seen of [160, 181, 200, 240, 300]) {
    assert.ok(field(seen) >= 24, 'never less than a line');
    assert.ok(field(seen) + rest <= Math.max(104, seen - 64), `${seen}: ${field(seen)}`);
    assert.equal(waits(seen), 4 + Math.max(44, seen - 220));
  }
});

test('words read the other way than the page begin where the line does, beside its mark', () => {
  const words = at('.pu-composer__words').flatMap((b) => b.decls);
  assert.deepEqual(words.filter((d) => d.prop === 'text-align').map((d) => d.value), ['-webkit-match-parent', 'match-parent']);
  for (const own of ['.pu-composer__words', '.pu-composer__held > .pu-composer__words', '.pu-composer__name', '.pu-composer__input']) {
    assert.deepEqual(at(own).flatMap((b) => b.decls).filter((d) => /inline|left|right/.test(d.prop)).map((d) => d.prop), [], own);
  }
});

test('folded it is the same elements: some do not show, the rest stand on one line, and the field is one line of it', () => {
  const folded = '.pu-composer[data-housing="folded"]';
  const hidden = blocks.filter((b) => b.prelude.includes('folded') && b.decls.some((d) => d.prop === 'display' && d.value === 'none')).flatMap((b) => selectors(b.prelude)).join(' ');
  for (const part of ['waiting', 'held', 'chips', 'side', 'end']) assert.ok(hidden.includes(`.pu-composer__${part}`), part);
  for (const part of ['input', 'send', 'count', 'open']) assert.ok(!hidden.includes(`.pu-composer__${part}`), part);
  assert.equal(decl(`${folded} > .pu-composer__box`, 'height'), 'var(--pu-composer-folded)');
  assert.equal(decl(`${folded} .pu-composer__input`, 'max-height'), 'var(--pu-composer-leading)');
  assert.equal(decl(`${folded} .pu-composer__row`, 'display'), 'contents');
  assert.deepEqual([decl('.pu-composer__count', 'display'), decl(`${folded} .pu-composer__count`, 'display')], ['none', 'block']);
  assert.deepEqual([decl('.pu-composer__open', 'display'), decl(`${folded} .pu-composer__open`, 'display')], ['none', 'inline-grid']);
});

test('the list under a slash is as wide and as tall as Add’s menu may be', () => {
  assert.equal(decl('.pu-slashlist', 'width'), 'var(--pu-composer-menu)');
  assert.equal(decl('.pu-slashlist', 'max-height'), 'min(var(--pu-composer-menu-most), 62vh)');
  const fixed = sheets.find((s) => s.file === 'tokens.css')!.blocks.flatMap((b) => b.decls);
  for (const [token, value] of [['--pu-composer-menu', '272px'], ['--pu-composer-menu-most', '420px'], ['--pu-composer-lines', '6'], ['--pu-composer-chip-label', '168px']]) assert.deepEqual(fixed.filter((d) => d.prop === token).map((d) => d.value), [value], token);
});

test('nothing in it can be selected by a hold but what is typed, and the arrow stays the arrow over its buttons', () => {
  assert.deepEqual([decl('.pu-composer', 'user-select'), decl('.pu-composer', '-webkit-touch-callout')], ['none', 'none']);
  assert.deepEqual([decl('.pu-composer__box', 'cursor'), decl('.pu-composer__row', 'cursor'), decl('.pu-composer__chips', 'cursor')], ['var(--pu-cursor-text)', 'var(--pu-cursor-arrow)', 'var(--pu-cursor-arrow)']);
});

test('a contrast theme: the box, a line and a chip have an edge, the keyboard and what is carried a ring, Send its own pair', () => {
  for (const part of ['.pu-composer__box', '.pu-composer__line', '.pu-composer__chip']) assert.equal(decl(part, 'border', forced), '1px solid CanvasText', part);
  assert.equal(decl('.pu-composer__box:has(> .pu-composer__input:focus)', 'outline', forced), '2px solid Highlight');
  assert.equal(decl('.pu-composer[data-over] > .pu-composer__box', 'outline', forced), '2px dashed Highlight');
  assert.deepEqual([decl('.pu-composer__send', 'background', forced), decl('.pu-composer__send', 'color', forced)], ['ButtonText', 'ButtonFace']);
  assert.equal(decl('.pu-composer__send[data-off]', 'color', forced), 'GrayText');
});
