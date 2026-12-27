// The chat's window's stylesheet read as text: its measures are the arithmetic's own numbers; what a drag writes on it is
// read by it alone; folded, nothing in it is taken away but by sight; its edges are where they are said to be; one frame
// that says how it stands by its line and its shadow; the field no taller than half of it; and a contrast theme's lines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { arithmetic, blockOf, context, PRELUDE, resolve } from '../../scripts/styles/contrast.ts';
import { DOCK, FLOAT, MARGIN } from '../react/chat-place.ts';

const sheets = loadSheets();
const blocks = sheets.find((s) => s.file === 'components/chat.css')!.blocks;
const typed = sheets.find((s) => s.file === 'components/composer.css')!.blocks;
const forced = '@media (forced-colors: active)';
/** The declarations of every block that has `where` among its selectors, outside a media query or in the one named. */
const at = (where: string, under?: string, from: readonly Block[] = blocks): Block[] =>
  from.filter((b) => selectors(b.prelude).includes(where) && (under ? b.path.includes(under) : !b.path.some((p) => p.startsWith('@media'))));
const decl = (where: string, prop: string, under?: string): string | undefined => at(where, under).flatMap((b) => b.decls).findLast((d) => d.prop === prop)?.value;
const root = context(sheets, 'dark', 'compact');
const px = (token: string): number => Number.parseFloat(root.get(token) ?? 'NaN');
const FOLDED = '.pu-chat[data-housing="folded"]';
const LOW = '.pu-chat[data-fold="field"]';

test('its measures are the arithmetic’s, for what is drawn before anything can be measured', () => {
  assert.deepEqual(['dock', 'float-w', 'float-h', 'margin'].map((name) => px(`--pu-chat-${name}`)), [DOCK.rest, FLOAT.w, FLOAT.h, MARGIN]);
  const window = '.pu-chat[data-form="window"]:is([data-housing="floating"], [data-housing="folded"])';
  assert.deepEqual([decl(window, '--pu-chat-in'), decl(window, '--pu-chat-inset')], ['var(--pu-chat-margin)', 'auto var(--pu-chat-in) var(--pu-chat-in) auto'], 'the corner at the end of the foot');
  assert.equal(decl(`${window}:dir(rtl)`, '--pu-chat-inset'), 'auto auto var(--pu-chat-in) var(--pu-chat-in)', 'which is the left one in a page that reads from the right');
  assert.equal(decl('.pu-chat[data-form="window"][data-housing="folded"]', '--pu-chat-w'), 'min(var(--pu-chat-dock), 100% - 2 * var(--pu-chat-margin))', 'folded, as wide as the column');
  assert.deepEqual([decl(window, 'position'), decl('.pu-chat[data-in-window]:is([data-housing="floating"], [data-housing="folded"])', 'position')], ['absolute', 'fixed']);
  assert.equal(decl('.pu-chat', '--pu-chat-w'), 'var(--pu-chat-dock)');
});

test('every scope sets its head and its line; under a finger there is no window, whatever a server has drawn', () => {
  const want = { compact: ['40px', '28px', 'flex'], comfortable: ['44px', '32px', 'flex'], touch: ['44px', '44px', 'none'] } as const;
  for (const [name, values] of Object.entries(want)) {
    const map = props(blockOf(sheets, PRELUDE[name as keyof typeof want]));
    assert.deepEqual(['head', 'line', 'window'].map((n) => map.get(`--pu-chat-${n}`)), [...values], name);
  }
  assert.equal(decl('.pu-chat', 'display'), 'var(--pu-chat-window)');
  assert.equal(decl('.pu-chat[data-form="sheet"]', 'display'), 'flex', 'but the sheet’s');
});

test('what is written on it at every frame of a drag is read by it alone, and not handed down to a long talk', () => {
  for (const name of ['inset', 'w', 'h']) {
    const rule = blocks.find((b) => b.prelude === `@property --pu-chat-${name}`)!;
    assert.equal(rule.decls.find((d) => d.prop === 'inherits')?.value, 'false', name);
    for (const b of blocks) for (const d of b.decls) if (d.value.includes(`var(--pu-chat-${name})`)) assert.match(b.prelude, /^\.pu-chat(\[[^\]]*\]|:is\([^)]*\))*$/, `${b.prelude} reads it`);
  }
});

test('it goes from one place to another in 360 ms, and at once where less motion is asked for', () => {
  assert.equal(root.get('--pu-chat-move'), '360ms');
  const less = sheets.find((s) => s.file === 'tokens.css')!.blocks.filter((b) => b.path.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(less.some((b) => b.decls.some((d) => d.prop === '--pu-chat-move' && d.value === '0ms')));
});

test('folded, its head and its talk are out of sight and out of reach, and still there: what is taken out of a page loses its place', () => {
  const hidden = `${FOLDED} :is(.pu-chat__head, .pu-chat__room)`;
  assert.deepEqual([decl(hidden, 'visibility'), decl(hidden, 'opacity')], ['hidden', '0']);
  const gone = blocks.filter((b) => b.decls.some((d) => d.prop === 'display' && d.value === 'none')).flatMap((b) => selectors(b.prelude));
  assert.deepEqual(gone, [`${LOW} .pu-chat__foot > :not(.pu-composer, :has(.pu-composer))`, '.pu-chat__tag'], 'but what stands over the field');
  // As large as the talk was, or would be, whatever the folded window is.
  const room = '.pu-chat[data-form="window"][data-housing="folded"] .pu-chat__room';
  assert.deepEqual([decl(room, 'width'), decl(room, 'height')], ['var(--pu-chat-float-w)', 'calc(var(--pu-chat-float-h) - 140px)']);
  assert.equal(decl('.pu-chat__room', 'position'), 'absolute');
});

test('docked, an even line and no shadow; over the work, a shadow of its own, and on a light page never a dark one', () => {
  assert.equal(decl('.pu-chat__frame', 'box-shadow'), '0 0 0 1px var(--pu-line)');
  assert.equal(decl('.pu-chat:is([data-housing="floating"], [data-housing="folded"]) > .pu-chat__frame', 'box-shadow'), 'var(--pu-chat-shadow)');
  const strengths = (theme: 'dark' | 'light'): number[] => [...context(sheets, theme, 'compact').get('--pu-chat-shadow')!.matchAll(/\/ ([\d.]+)\)/g)].map((m) => Number(m[1]));
  assert.deepEqual(strengths('dark'), [0.1, 0.3, 0.55]);
  assert.ok(Math.max(...strengths('light')) <= 0.12, String(strengths('light')));
});

test('an edge is 6 px, half in the window and half out of it, and ends before the corners, which are 16 px of their own', () => {
  assert.deepEqual([px('--pu-chat-edge'), px('--pu-chat-edge-in'), px('--pu-chat-corner'), px('--pu-chat-edge-line')], [6, 14, 16, 2]);
  assert.equal(decl('.pu-chat__edge', '--pu-chat-edge-out'), 'calc(var(--pu-chat-edge) / -2)');
  for (const [edge, side] of [['e', 'right'], ['w', 'left'], ['s', 'bottom']] as const) assert.equal(decl(`.pu-chat__edge[data-edge="${edge}"]`, side), 'var(--pu-chat-edge-out)', edge);
  const top = '.pu-chat__edge:is([data-edge="n"], [data-edge="field"])';
  assert.equal(decl(top, 'top'), 'var(--pu-chat-edge-out)', 'and the field’s, at the top of its box');
  const line = '.pu-chat__edge[data-edge="field"]::before';
  assert.deepEqual([decl(line, 'top'), decl(line, 'bottom')], ['50%', 'calc(50% - var(--pu-chat-edge-line))'], 'whose line is in the box, on the ring it may have');
  const across = '.pu-chat__edge:is([data-edge="e"], [data-edge="w"], [data-edge="dock"])';
  assert.deepEqual([decl(across, 'top'), decl(across, 'bottom'), decl(across, 'width')], ['var(--pu-chat-edge-in)', 'var(--pu-chat-edge-in)', 'var(--pu-chat-edge)']);
  // Half a corner's target is out of the window: what is in it ends where the edge begins to be the edge's.
  assert.ok(px('--pu-chat-corner') / 2 <= px('--pu-chat-edge-in'));
  // The docked one is in the middle of the gap that a page leaves beside a column.
  const known = new Map(root);
  const dock = resolve(known, decl('.pu-chat__edge[data-edge="dock"]', 'inset-inline-start')!).replaceAll('px', '').replace('calc', '');
  assert.equal(arithmetic(dock), -(px('--pu-gap') / 2 + px('--pu-chat-edge') / 2));
});

test('an edge lights up under the pointer, in the hand and with the keyboard on it, and no other while one is in the hand', () => {
  assert.deepEqual([decl('.pu-chat__edge::before', 'opacity'), decl('.pu-chat__edge:is(:hover, [data-dragging], :focus-visible)::before', 'opacity')], ['0', '1']);
  assert.equal(decl('.pu-chat[data-dragging] > .pu-chat__edge:not([data-dragging])::before', 'opacity'), '0');
  assert.equal(decl('.pu-chat__edge', 'touch-action'), 'none');
  const tag = '.pu-chat__tag';
  assert.deepEqual([decl(tag, 'corner-shape'), decl(tag, 'border-radius'), decl(tag, 'font-variant-numeric')], ['round', 'var(--pu-radius-asset)', 'tabular-nums']);
});

test('what stands in it can ask how large it is: open by both its sides, folded by its width, since its height is its field’s', () => {
  assert.equal(decl('.pu-chat__frame', 'container'), 'pu-chat / size');
  const low = blocks.filter((b) => b.decls.some((d) => d.prop === 'height' && d.value === 'auto') && b.prelude.includes('pu-chat__frame'));
  assert.equal(low.length, 2);
  assert.equal(low.filter((b) => b.prelude.includes('data-fold="field"') && b.decls.some((d) => d.prop === 'container-type' && d.value === 'inline-size')).length, 1);
});

test('the field is as tall as it was pulled, no more than half of the window, and one line where it is folded', () => {
  const field = '.pu-composer__input';
  const least = at(field, undefined, typed).flatMap((b) => b.decls).find((d) => d.prop === 'min-height')!.value;
  assert.equal(least, 'max(var(--pu-composer-leading), min(var(--pu-composer-least), 50cqh))');
  assert.equal(at('.pu-composer', undefined, typed).flatMap((b) => b.decls).find((d) => d.prop === '--pu-composer-least')?.value, '0px');
  assert.equal(at('.pu-composer[data-housing="folded"] .pu-composer__input', undefined, typed).flatMap((b) => b.decls).find((d) => d.prop === 'min-height')?.value, '0');
  assert.equal(at('.pu-composer__box', undefined, typed).flatMap((b) => b.decls).find((d) => d.prop === 'position')?.value, 'relative', 'its edge is laid on its box');
  // A rule that says how tall it is by its text leaves the least alone.
  for (const b of typed) if (b.decls.some((d) => d.prop === 'field-sizing' && d.value === 'content')) assert.ok(!b.decls.some((d) => d.prop === 'min-height'));
});

test('in a corner at the top the line is under the field; at the right it is at the right', () => {
  assert.equal(decl('.pu-chat[data-corner~="top"][data-housing="folded"]', 'flex-direction'), 'column-reverse');
  assert.deepEqual([decl('.pu-chat[data-corner~="right"] > .pu-chat__line', 'margin-left'), decl('.pu-chat[data-corner~="left"] > .pu-chat__line', 'margin-right')], ['auto', 'auto']);
});

test('folded to a button it goes into the circle, empty, and nothing of it but the button is seen or reached there', () => {
  const button = '.pu-chat[data-form="window"][data-fold="button"]';
  assert.deepEqual([decl(button, '--pu-chat-in'), decl(button, 'width')], ['calc(2 * var(--pu-chat-margin))', 'auto'], '16 px from its corner, as large as the button');
  assert.deepEqual(['border-radius', 'corner-shape', 'box-shadow'].map((prop) => decl(`${button} > .pu-chat__frame`, prop)), ['calc(var(--pu-chatbutton-size) / 2)', 'round', 'var(--pu-chatbutton-shadow)']);
  assert.equal(decl(`${button}:not([data-moving]) > .pu-chat__frame`, 'visibility'), 'hidden', 'at rest; on its way it is seen');
  const typed = '.pu-chat[data-fold="button"] .pu-chat__foot';
  assert.deepEqual([decl(typed, 'visibility'), decl(typed, 'opacity'), decl(`${button} .pu-chat__foot`, 'width')], ['hidden', '0', 'var(--pu-chat-float-w)']);
  // What a script writes on the foot is its whole width, and it stands in the middle of a frame that is narrower.
  assert.deepEqual([decl('.pu-chat__foot', 'box-sizing'), decl('.pu-chat__foot', 'align-self'), decl('.pu-chat__foot', 'width')], ['border-box', 'center', '100%']);
  // Its corners and its shadow go along, but where it is folded to its field, which has no frame.
  assert.match(decl('.pu-chat__frame', 'transition')!, /^border-radius var\(--pu-chat-move\).+box-shadow var\(--pu-chat-move\)/);
  assert.equal(decl('.pu-chat[data-form="window"][data-fold="field"] > .pu-chat__frame', 'transition'), 'none');
});

test('under a finger the button stands by the screen, clear of its edges and of what is at its foot, and no sheet is seen', () => {
  const sheet = '.pu-chat-sheet:has(.pu-chat[data-fold="button"])';
  assert.deepEqual([decl(sheet, 'visibility'), decl(sheet, 'animation-duration')], ['hidden', '0s']);
  const round = '.pu-chat[data-form="sheet"] > .pu-chatbutton';
  assert.deepEqual(['position', 'visibility', 'bottom', 'inset-inline-end'].map((prop) => decl(round, prop)), [
    'fixed',
    'visible',
    'calc(16px + max(var(--pu-safe-bottom), var(--pu-sheet-bottom), var(--pu-keyboard)))',
    'calc(16px + max(var(--pu-safe-left), var(--pu-safe-right)))',
  ]);
});

test('open, its grabber has a finger’s room over its head, whatever a half-open sheet says of its own', () => {
  const room = (all: readonly Block[]): Block[] => all.filter((b) => b.prelude.includes('.pu-sheet__grab::after') && b.decls.some((d) => d.prop === 'height'));
  const [own, ...more] = room(blocks);
  assert.ok(own && !more.length);
  assert.deepEqual([own.decls.find((d) => d.prop === 'height')!.value, own.prelude.includes(':not([data-detent="peek"])')], ['44px', true]);
  // The chat's sheet comes after it: of two rules of one weight it is the last that holds.
  const weight = (selector: string): number => selector.match(/\.[\w-]+|\[[^\]]+\]/g)!.length;
  const sheet = room(sheets.find((s) => s.file === 'components/sheet.css')!.blocks).flatMap((b) => selectors(b.prelude));
  assert.ok(sheet.length > 2 && sheet.every((one) => weight(one) <= weight(own.prelude)), `${Math.max(...sheet.map(weight))} names in the sheet’s, ${weight(own.prelude)} in the chat’s`);
});

test('under a finger the folded sheet’s talk is as wide as the open one’s, so that it is where it was', () => {
  const low = '.pu-chat[data-form="sheet"][data-fold="field"]';
  assert.deepEqual([decl(low, 'padding'), decl(`${low} .pu-chat__room`, 'left'), decl(`${low} .pu-chat__room`, 'width')], ['0 8px', '-8px', 'calc(100% + 16px)']);
});

test('under a finger the sheet’s own ground is the window’s; its head can be held, and only what is said can be selected', () => {
  const sheet = '.pu-chat[data-form="sheet"]';
  assert.deepEqual([decl(`${sheet} > .pu-chat__frame`, 'background'), decl(`${sheet} > .pu-chat__frame`, 'box-shadow')], ['none', 'none']);
  assert.deepEqual([decl(sheet, 'user-select'), decl(`${sheet} .pu-chat__room`, 'user-select')], ['none', 'text']);
  assert.equal(decl(`${sheet} .pu-talk__log`, 'touch-action'), 'pan-y');
  // The home strip is kept clear of once: by the field, where no keyboard is over it.
  assert.equal(decl(`${sheet} .pu-chat__foot`, 'padding'), '0 8px calc(8px + max(0px, var(--pu-safe-bottom) - var(--pu-keyboard)))');
});

test('in a contrast theme the window and its line have borders, and an edge that is pulled or focused a line of its own', () => {
  assert.equal(decl('.pu-chat[data-form="window"] > .pu-chat__frame', 'border', forced), '1px solid CanvasText');
  assert.equal(decl('.pu-chat__line', 'border', forced), '1px solid CanvasText');
  assert.equal(decl('.pu-chat__edge:is(:hover, [data-dragging], :focus-visible)::before', 'background', forced), 'Highlight');
  assert.equal(decl('.pu-chat__edge:focus-visible', 'outline', forced), '2px solid Highlight');
});
