// The colour parts' stylesheet read as text: rings outside a shape whose box no state changes, true circles, a puck seen on
// any colour, measures from the density scope, words kept out of what moves, and a contrast theme that keeps the colours.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, arithmetic, blockOf, context, resolve } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const blocks = sheets.find((s) => s.file === 'components/colour.css')!.blocks;
const forced = (b: Block): boolean => b.path.includes('@media (forced-colors: active)');
const whole = (b: Block): string => b.path.filter((p) => !p.startsWith('@')).reduce((all, p) => (p.includes('&') ? p.replaceAll('&', all) : all ? `${all} ${p}` : p), '');
const decl = (selector: string, prop: string, contrast = false): string | undefined => {
  let value: string | undefined;
  for (const b of blocks) if (forced(b) === contrast && selectors(whole(b)).includes(selector)) for (const d of b.decls) if (d.prop === prop) value = d.value;
  return value;
};

test('no state of a swatch changes its box: linked, chosen and focus are rings outside the shape', () => {
  for (const b of blocks.filter((x) => /pu-swatch/.test(whole(x)) && /linked|chosen|focus|hover|mixed|clear/.test(whole(x)) && !/::(before|after)/.test(whole(x))))
    for (const d of b.decls) assert.ok(!/^(width|height|min-|max-|margin|padding|border$|border-width|inset|transform|scale)/.test(d.prop), `${whole(b)}: ${d.prop}`);
  for (const part of ['.pu-swatch[data-linked] > .pu-swatch__shape::before', '.pu-swatch[data-chosen] > .pu-swatch__shape::after']) assert.match(decl(part, 'inset') ?? '', /^calc\(-1 \*/, part);
  assert.match(decl('.pu-swatch:focus-visible > .pu-swatch__shape', 'outline-offset') ?? '', /--pu-swatch-rings/);
});

test('a circle is a true circle, whatever corner the theme draws, its rings and the puck too', () => {
  for (const part of ['.pu-swatch[data-shape="circle"] > .pu-swatch__shape', '.pu-swatch[data-shape="circle"] > .pu-swatch__shape::before', '.pu-swatch[data-shape="circle"] > .pu-swatch__shape::after', '.pu-colourpicker__puck', '.pu-colourpicker__glass']) assert.equal(decl(part, 'corner-shape'), 'round', part);
});

test('a swatch is its scope’s size, its target at least the scope’s; the field and the strips are a finger’s under one', () => {
  assert.equal(decl('.pu-swatch', 'width'), 'var(--pu-swatch-size)');
  assert.equal(decl('.pu-swatch[data-press]', 'min-width'), 'var(--pu-target)');
  const names = ['--pu-swatch-size', '--pu-colourvalue-swatch', '--pu-colourpicker-field', '--pu-colourpicker-strip'];
  const wanted = { compact: ['16px', '16px', '132px', '12px'], comfortable: ['20px', '20px', '132px', '12px'], touch: ['44px', '24px', '180px', '44px'] } as const;
  for (const [scope, sizes] of Object.entries(wanted)) assert.deepEqual(names.map((n) => props(blockOf(sheets, PRELUDE[scope as keyof typeof wanted])).get(n)), sizes, scope);
  assert.equal(decl('.pu-colourpicker__strip', 'height'), 'max(24px, var(--pu-colourpicker-strip))', '24 px to hit where 12 are drawn');
});

test('a strip’s ends are half circles where it is no thicker than it is round; under a finger it has the part’s own corner', () => {
  const strip = '.pu-colourpicker__strip::before';
  assert.equal(decl(strip, 'border-radius'), 'calc(var(--pu-radius-lg) * 0.86)');
  for (const [scope, pill] of [['compact', true], ['comfortable', true], ['touch', false]] as const) {
    const map = context(sheets, 'dark', scope);
    const px = (text: string): number => arithmetic(resolve(map, text).replace(/calc|px/g, ''));
    assert.equal(px('var(--pu-colourpicker-strip)') <= 2 * px(decl(strip, 'border-radius')!), pill, scope);
  }
  assert.equal(decl(`.pu-colourpicker:not([data-touch]) ${strip}`, 'corner-shape'), 'round');
  assert.equal(decl(strip, 'corner-shape'), undefined);
});

test('the puck is white in a dark ring; the field and the strips are the finger’s and read left to right in any page', () => {
  assert.match(decl('.pu-colourpicker__puck', 'border') ?? '', /--pu-colourpicker-ring\)/);
  assert.match(decl('.pu-colourpicker__puck', 'box-shadow') ?? '', /--pu-colourpicker-ring-out/);
  assert.equal(decl('.pu-colourpicker__slide', 'touch-action'), 'none');
  assert.equal(decl('.pu-colourpicker__slide', 'direction'), 'ltr');
});

test('what is said of a code stands on a line kept for it, so nothing under it moves', () => {
  assert.equal(decl('.pu-colourpicker__code > .pu-colourpicker__note', 'position'), 'absolute');
  assert.equal(decl('.pu-colourpicker__code > .pu-textfield > .pu-field__hint', 'position'), 'absolute');
  assert.equal(decl('.pu-colourpicker__code > .pu-textfield > .pu-field__hint', 'color'), 'var(--pu-danger)');
});

test('a contrast theme keeps the colours and gives every ring and edge the system’s', () => {
  for (const part of ['.pu-swatch__shape', '.pu-colourpicker__field', '.pu-colourpicker__puck']) assert.equal(decl(part, 'forced-color-adjust', true), 'none', part);
  assert.match(decl('.pu-swatch:focus-visible > .pu-swatch__shape', 'outline', true) ?? '', /Highlight/);
  assert.match(decl('.pu-colourvalue__field', 'border', true) ?? '', /ButtonText/);
});
