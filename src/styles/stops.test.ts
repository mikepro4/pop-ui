// The stylesheet of a gradient's stops read as text: measures from the density scope, a finger's target on every stop with
// the scroll left to the rest, rings that change no box, true circles, and a contrast theme that keeps the colours.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, blockOf } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const blocks = sheets.find((s) => s.file === 'components/stops.css')!.blocks;
const forced = (b: Block): boolean => b.path.includes('@media (forced-colors: active)');
const whole = (b: Block): string => b.path.filter((p) => !p.startsWith('@')).reduce((all, p) => (p.includes('&') ? p.replaceAll('&', all) : all ? `${all} ${p}` : p), '');
const decl = (selector: string, prop: string, contrast = false): string | undefined => {
  let value: string | undefined;
  for (const b of blocks) if (forced(b) === contrast && selectors(whole(b)).includes(selector)) for (const d of b.decls) if (d.prop === prop) value = d.value;
  return value;
};

test('the bar, the lane, a stop, how far off is off and the place’s field are the scope’s: its numbers are larger in each', () => {
  const names = ['--pu-stops-bar', '--pu-stops-lane', '--pu-stops-stop', '--pu-stops-off', '--pu-stops-place'];
  const wanted = { compact: ['20px', '18px', '12px', '32px', '64px'], comfortable: ['24px', '20px', '14px', '32px', '80px'], touch: ['32px', '44px', '28px', '60px', '88px'] } as const;
  for (const [scope, sizes] of Object.entries(wanted)) assert.deepEqual(names.map((n) => props(blockOf(sheets, PRELUDE[scope as keyof typeof wanted])).get(n)), sizes, scope);
  assert.equal(decl('.pu-stops__bar', 'height'), 'var(--pu-stops-bar)');
  assert.equal(decl('.pu-stops__lane', 'height'), 'var(--pu-stops-lane)');
  assert.match(decl('.pu-stops__rest', 'flex') ?? '', /var\(--pu-stops-place\)/);
  assert.equal(decl('.pu-stops', '--pu-stops-place'), undefined, 'and nowhere else');
});

test('a finger held anywhere on it opens its menu and selects no word of it', () => {
  assert.deepEqual(['user-select', '-webkit-user-select', '-webkit-touch-callout'].map((prop) => decl('.pu-stops', prop)), ['none', 'none', 'none']);
});

test('a finger holds a stop and scrolls by everything else, and by a swipe up from a stop where a browser can be told so; the bar reads left to right in any page', () => {
  const said = blocks.filter((b) => whole(b) === '.pu-stops__stop').flatMap((b) => b.decls.filter((d) => d.prop === 'touch-action').map((d) => d.value));
  assert.deepEqual(said, ['none', 'pan-down'], 'one that knows no single way holds it all');
  assert.equal(decl('.pu-stops[data-touch] .pu-stops__stop', '--pu-stops-hit'), '44px');
  for (const part of ['.pu-stops__bar', '.pu-stops__lane']) assert.equal(decl(part, 'touch-action'), 'pan-y', part);
  for (const part of ['.pu-stops__stop', '.pu-stops__tick', '.pu-stops__tag', '.pu-stops__bin']) assert.match(decl(part, 'left') ?? '', /--pu-stops-at/, part);
});

test('the chosen one’s colour has a line of its own where its code would be cut: the row wraps, and asks for the swatch’s room and the widest code’s', () => {
  assert.deepEqual([decl('.pu-stops__edit', 'display'), decl('.pu-stops__edit', 'flex-wrap')], ['flex', 'wrap']);
  const [grow, , ...basis] = decl('.pu-stops__colour', 'flex')!.split(' ');
  assert.equal(basis.join(' '), 'calc(var(--pu-colourvalue-swatch) + 16px + 5.1em)');
  assert.equal(decl('.pu-stops__colour', 'font'), 'var(--pu-font-number)', 'measured in the type the code is written in');
  assert.ok(Number(grow) > 10_000 * Number(decl('.pu-stops__rest', 'flex')!.split(' ')[0]), 'on one line the place is no wider than its scope says');
  for (const part of ['.pu-stops__colour', '.pu-stops__rest']) assert.match(decl(part, 'min-height') ?? '', /--pu-value-height.*--pu-iconbutton/, `${part}: as tall empty as full`);
});

test('a stop pulled off is drawn over what is under the lane, and nothing grows by it', () => {
  assert.equal(decl('.pu-stops[data-state="dragging"] .pu-stops__lane', 'contain'), 'layout');
});

test('what marks the bar takes no press, and is a true circle', () => {
  for (const part of ['.pu-stops__tick', '.pu-stops__bin']) assert.deepEqual([decl(part, 'pointer-events'), decl(part, 'corner-shape')], ['none', 'round'], part);
  for (const part of ['.pu-stops__tag', '.pu-stops__mixed']) assert.equal(decl(part, 'pointer-events'), 'none', part);
});

test('in Lights, with its tones marked on it, this bar is the sequence’s own: the one Lights draws is not shown', () => {
  assert.equal(decl('.pu-lights__sequence:has(.pu-stops[data-ticks]) > .pu-lights__bar', 'display'), 'none');
});

test('chosen and focused are rings: neither changes a stop’s box', () => {
  for (const b of blocks.filter((x) => /\[data-chosen\]$|:focus-visible/.test(whole(x)) && !/not\(/.test(whole(x)))) for (const d of b.decls) assert.ok(!/^(width|height|min-|max-|margin|padding|border$|inset|top|left)/.test(d.prop), `${whole(b)}: ${d.prop}`);
  assert.match(decl('.pu-stops__stop:focus-visible > .pu-swatch > .pu-swatch__shape', 'outline') ?? '', /--pu-accent/);
});

test('a contrast theme keeps the gradient’s colours, with an edge and rings of the system’s', () => {
  assert.equal(decl('.pu-stops__paint', 'forced-color-adjust', true), 'none');
  assert.match(decl('.pu-stops__bar', 'outline', true) ?? '', /CanvasText/);
  assert.match(decl('.pu-stops__stop:focus-visible > .pu-swatch > .pu-swatch__shape', 'outline', true) ?? '', /Highlight/);
});
