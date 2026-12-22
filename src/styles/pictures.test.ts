// The look of PictureField, Focus and FontPicker, read from their stylesheets: measures in each scope, a picture lies
// flat, what is drawn on a picture is even and never eases, rows are straight with a line between, a contrast theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, blockOf } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const of = (name: string): Block[] => sheets.find((s) => s.file === `components/${name}.css`)!.blocks;
const FORCED = '@media (forced-colors: active)';
const decl = (blocks: Block[], selector: string, prop: string, forced = false): string | undefined =>
  blocks.find((b) => b.path.includes(FORCED) === forced && selectors(b.prelude).includes(selector) && b.decls.some((d) => d.prop === prop))?.decls.find((d) => d.prop === prop)?.value;
const picture = of('picture-field');
const focus = of('focus-point');
const fonts = of('font-picker');

test('every scope sets the measures: a tile of 48 px (56 under a finger) in a row of 48 (64), a font’s row of 32 (52)', () => {
  for (const [scope, tile, row, acts, font] of [
    ['compact', '48px', '48px', '0', '32px'],
    ['comfortable', '48px', '48px', '0', '32px'],
    ['touch', '56px', '64px', '1', '52px'],
  ] as const) {
    const map = props(blockOf(sheets, PRELUDE[scope]));
    assert.deepEqual(['--pu-picturefield-tile', '--pu-picturefield-row', '--pu-picturefield-acts', '--pu-fontpicker-row'].map((name) => map.get(name)), [tile, row, acts, font], scope);
  }
});

test('a picture lies flat in every state: no shadow under it, in its own shape, as large as its place allows', () => {
  for (const b of picture)
    for (const d of b.decls)
      if (d.prop === 'box-shadow') assert.ok(d.value === 'none' || /^inset 0 0 0 /.test(d.value), `${b.prelude}: ${d.value}`);
  assert.equal(decl(picture, '.pu-picturefield__still > :where(img, video, canvas, svg, picture)', 'object-fit'), 'contain');
});

test('a file held over the field: an even ring of the accent, and nothing inside it is entered or left', () => {
  assert.equal(decl(picture, '.pu-picturefield__drop', 'box-shadow'), 'inset 0 0 0 1.5px var(--pu-accent)');
  assert.equal(decl(picture, '.pu-picturefield[data-over] > *', 'pointer-events'), 'none');
});

test('a hold selects none of their words and shows no callout; what is typed in the search still is selected', () => {
  for (const [blocks, part] of [[picture, '.pu-picturefield'], [focus, '.pu-focuspoint__body']] as const) {
    assert.equal(decl(blocks, part, 'user-select'), 'none', part);
    assert.equal(decl(blocks, part, '-webkit-touch-callout'), 'none', part);
  }
  assert.equal(decl(fonts, '.pu-fontpicker__panel', 'user-select'), 'none');
  assert.equal(decl(fonts, '.pu-fontpicker__query', 'user-select'), 'text');
});

test('what lies on the picture follows the hand at once, is cut at the well’s edge, and the body leaves no touch to the browser', () => {
  for (const b of focus) for (const d of b.decls) assert.ok(d.prop !== 'transition' && d.prop !== 'animation' && !/9999/.test(d.value), `${b.prelude}: ${d.prop}`);
  assert.equal(decl(focus, '.pu-focuspoint__under', 'overflow'), 'hidden');
  assert.equal(decl(focus, '.pu-focuspoint__under', 'pointer-events'), 'none');
  // A kept box's name is over the lines of the boxes after it, and over nothing outside the well's marks.
  assert.deepEqual([decl(focus, '.pu-focuspoint__shape', 'z-index'), decl(focus, '.pu-focuspoint__under', 'isolation')], ['var(--pu-z-raised)', 'isolate']);
  assert.equal(decl(focus, '.pu-focuspoint__body', 'touch-action'), 'none');
  assert.equal(decl(focus, '.pu-focuspoint__crop', 'box-shadow'), 'inset 0 0 0 var(--pu-focuspoint-crop-line) var(--pu-canvas-handle)');
});

test('under a finger Focus’s picture is held to 60% of the window’s height, so there is always page beside it to scroll by; at a desk it takes its whole width', () => {
  const rule = decl(focus, '.pu-focuspoint .pu-frame__picture', 'max-width')!;
  assert.equal(decl(focus, '.pu-focuspoint .pu-frame__picture', 'margin-inline'), 'auto', 'in the middle of its place');
  const tokens = sheets.find((s) => s.file === 'tokens.css')!.blocks.flatMap((b) => b.decls);
  const most = tokens.find((d) => d.prop === '--pu-focuspoint-picture-most')!.value;
  /** The most it may be wide, worked out from the stylesheets as written. */
  const widest = (scope: keyof typeof PRELUDE, place: number, window: number, ratio: number): number => {
    const held = props(blockOf(sheets, PRELUDE[scope])).get('--pu-focuspoint-held')!;
    const sum = rule
      .replaceAll('var(--pu-focuspoint-picture-most)', `(${most})`)
      .replaceAll(/([\d.]+)svh/g, (_, share: string) => `(${window} * ${share} / 100)`)
      .replaceAll('var(--pu-focuspoint-ratio)', String(ratio))
      .replaceAll('var(--pu-focuspoint-held)', held)
      .replaceAll('100%', String(place))
      .replaceAll('calc(', '(')
      .replaceAll('max(', 'Math.max(');
    // Not in --pu-viewport-h either, which a keyboard shortens: the picture would be another size under the hand.
    assert.match(sum, /^([\d\s.+\-*/(),]|Math\.max)+$/, sum);
    return new Function(`return ${sum};`)() as number;
  };
  for (const [window, ratio] of [[390, 16 / 9], [844, 1 / 3], [844, 9 / 16]] as const) {
    const wide = Math.min(812, widest('touch', 812, window, ratio));
    assert.ok(Math.abs(wide / ratio - window * 0.6) < 0.01, `${ratio} in a window ${window} px tall: ${wide / ratio} px`);
    for (const desk of ['compact', 'comfortable'] as const) assert.ok(widest(desk, 812, window, ratio) >= 812, desk);
  }
  assert.ok(widest('touch', 358, 844, 16 / 9) > 358, 'one that is not so tall keeps its width under a finger too');
});

test('the rows of the list are straight, parted by a real top border, unseen on the first of a group and on a heading; the search and the count stay', () => {
  for (const part of ['.pu-fontpicker__row', '.pu-fontpicker__heading']) {
    assert.equal(decl(fonts, part, 'border-radius'), '0', part);
    assert.equal(decl(fonts, part, 'border-width'), 'var(--pu-hairline) 0 0', part);
    assert.equal(decl(fonts, part, 'height'), 'var(--pu-fontpicker-row)', part);
    assert.equal(decl(fonts, part, 'box-sizing'), 'border-box', part);
  }
  for (const part of ['.pu-fontpicker__row[data-first]', '.pu-fontpicker__heading']) assert.ok(fonts.some((b) => selectors(b.prelude).includes(part) && b.decls.some((d) => d.prop === 'border-color' && d.value === 'transparent')), part);
  assert.equal(decl(fonts, '.pu-fontpicker__panel > .pu-fontpicker__scroll', 'overflow-y'), 'auto');
  assert.equal(decl(fonts, '.pu-fontpicker__panel[data-touch] > .pu-fontpicker__search', 'position'), 'sticky');
  assert.equal(decl(fonts, '.pu-fontpicker__query', 'font'), 'var(--pu-font-field)', '16 px under a finger, so a phone does not zoom');
  // A name read the other way than the page is cut at its own end and still stands at the row's start, not at its own:
  // by the page's direction, in Chrome's word and in everyone's. A logical margin on it would be taken by its own.
  const name = fonts.filter((b) => selectors(b.prelude).includes('.pu-fontpicker__name')).flatMap((b) => b.decls);
  assert.deepEqual(name.filter((d) => d.prop === 'text-align').map((d) => d.value), ['-webkit-match-parent', 'match-parent']);
  assert.ok(!name.some((d) => /inline/.test(d.prop)), 'nothing on it is laid by its own direction');
});

test('a contrast theme: the tile and the veil keep an edge, the crop and the kept parts are drawn, the row in hand is Highlight', () => {
  assert.match(decl(picture, '.pu-picturefield__tile', 'border', true) ?? '', /CanvasText/);
  assert.match(decl(picture, '.pu-picturefield__drop', 'border', true) ?? '', /Highlight/);
  assert.match(decl(focus, '.pu-focuspoint__crop', 'border', true) ?? '', /CanvasText/);
  assert.equal(decl(focus, '.pu-focuspoint__shade', 'forced-color-adjust', true), 'none');
  assert.equal(decl(fonts, '.pu-fontpicker__row[data-active]', 'background', true), 'Highlight');
});
