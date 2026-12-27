// The film's stylesheet and its map's read as text: every scope's measures; open, chosen and found said by even rings;
// words that hold on the whitest picture; what a low timeline gives up, in order; a hold with no selection and no
// callout; the map's window as wide as the part in view and never lost; an indicator for every state in a contrast theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { contrast, over, parseColour } from '../../scripts/styles/colour.ts';
import { PRELUDE, THEMES, blockOf, colourOf, context, resolve } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const blocks = ['components/scenes.css', 'components/minimap.css'].flatMap((file) => sheets.find((s) => s.file === file)!.blocks);
const forced = '@media (forced-colors: active)';
/** The last value a property has in the rules of one selector: outside any at-rule but the layer, or inside the one named. */
const decl = (where: string, prop: string, under?: string): string | undefined =>
  blocks
    .filter((b: Block) => selectors(b.prelude).includes(where) && (under ? b.path.includes(under) : !b.path.some((p) => p.startsWith('@media') || p.startsWith('@container'))))
    .flatMap((b) => b.decls)
    .findLast((d) => d.prop === prop)?.value;

test('every scope sets the measures: scenes of 24 and 46 px at the least, the side beside the strip or over it, a map of 20 and 44', () => {
  const names = ['--pu-scenes-least', '--pu-scenes-areas', '--pu-scenes-side', '--pu-scenes-height', '--pu-minimap-height', '--pu-minimap-band'];
  const want = {
    compact: ['24px', '"side strip" "side map"', 'column nowrap', '216px', '20px', '10px'],
    comfortable: ['24px', '"side strip" "side map"', 'column nowrap', '216px', '20px', '10px'],
    touch: ['46px', '"side side" "map map" "strip strip"', 'row wrap', '320px', '44px', '12px'],
  } as const;
  for (const [scope, values] of Object.entries(want)) {
    const map = props(blockOf(sheets, PRELUDE[scope as keyof typeof want]));
    assert.deepEqual(names.map((n) => map.get(n)), [...values], scope);
  }
});

test('the ruler is drawn as the timeline’s, 32 px at the most, and pressed over a finger’s 44, under touch alone', () => {
  assert.equal(decl('.pu-scenes', '--pu-scenes-ruler'), 'min(var(--pu-timeline-ruler), 32px)');
  const room = '.pu-scenes__ruler::after';
  assert.deepEqual([decl(room, 'inset'), decl(room, 'bottom'), decl(room, 'display')], ['0', 'calc(100% - max(100%, var(--pu-target)))', 'var(--pu-touch-only)']);
});

test('open, chosen and the keys are said by rings even all round, one stronger than the next; carried has a shadow and the open one’s ring', () => {
  const tile = '.pu-scenes__tile';
  assert.equal(decl(`${tile}[data-open]`, 'box-shadow'), '0 0 0 2px var(--pu-accent)');
  assert.equal(decl(`${tile}[data-chosen]`, 'box-shadow'), '0 0 0 1.5px var(--pu-accent-line)');
  assert.equal(decl(`.pu-scenes__strip:focus-visible ${tile}[data-active]::after`, 'box-shadow'), 'var(--pu-focus-ring)');
  assert.match(decl(`.pu-scenes__sheet ${tile}[data-lifted]`, 'box-shadow') ?? '', /^0 0 0 2px var\(--pu-accent\),\s+var\(--pu-timeline-bar-lift\)$/);
  assert.equal(decl('.pu-minimap__window', 'box-shadow'), 'inset 0 0 0 1.5px var(--pu-minimap-window)');
  // Bent as the tile is, or the picture shows between the ring outside it and the one inside; and over the hatch.
  assert.deepEqual(['border-radius', 'corner-shape', 'z-index'].map((prop) => decl(`${tile}::after`, prop)), ['calc(var(--pu-scenes-tile-radius) * var(--pu-radius-scale))', 'var(--pu-corner-shape)', '1']);
  assert.equal(decl(tile, 'border-radius'), 'calc(var(--pu-scenes-tile-radius) * var(--pu-radius-scale))');
  assert.equal(decl(`${tile}[data-widened]::before`, 'z-index'), '1');
  // The ring of the open tile is outside it: two scenes 2 px apart never cover each other's.
  assert.equal(decl(`${tile}[data-open]`, 'z-index'), '1');
  for (const b of blocks) for (const d of b.decls) assert.ok(!/^border-(top|right|bottom|left|inline|block)/.test(d.prop), `${b.path.join(' ')}: ${d.prop}`);
});

test('while scenes are carried the flag is pale by colours of its own: the ruler’s numbers are never read through it, and its words hold 4.5 to 1', () => {
  const carried = blocks.filter((b) => b.prelude.includes('[data-carrying]') && b.prelude.includes('.pu-scenes__flag'));
  assert.deepEqual(carried.flatMap((b) => b.decls.map((d) => d.prop)), ['background', 'color']);
  for (const theme of THEMES) {
    const map = context(sheets, theme, 'compact');
    const [ground, ink] = ['background', 'color'].map((prop) => parseColour(resolve(map, carried[0]!.decls.find((d) => d.prop === prop)!.value)));
    const got = contrast(over(ink!, ground!), ground!);
    assert.ok(ground!.a === 1 && got >= 4.5, `${theme}: ${got.toFixed(2)} on a ground of ${ground!.a}`);
  }
  // A theme of two colours has its own: a rule there is as strong as this one, and stands after it.
  assert.match(carried[0]!.prelude, /^:where\(/);
});

test('a scene’s words hold 4.5 to 1 on the whitest picture and on its own ground, in both themes', () => {
  for (const theme of THEMES) {
    const map = context(sheets, theme, 'compact');
    const white = parseColour('#ffffff');
    const shaded = over(parseColour(map.get('--pu-scenes-shade')!), white);
    for (const prop of ['--pu-scenes-name', '--pu-scenes-number', '--pu-scenes-said']) {
      const written = decl('.pu-scenes__tile[data-pictured]', prop)!;
      const drawn = written.startsWith('var(') ? colourOf(map, written.slice(4, -1)) : parseColour(written);
      const got = contrast(over(drawn, shaded), shaded);
      assert.ok(got >= 4.5, `${prop} on a white picture, ${theme}: ${got.toFixed(2)}`);
    }
  }
});

test('the ring over a still is seen on any picture, and the share on the ring, 3 to 1 in both themes; it breathes on the open scene alone, by a length that less motion takes away', () => {
  const ring = '.pu-scenes__tile[data-pictured] .pu-scenes__share';
  assert.equal(decl(ring, 'background'), 'var(--pu-scenes-shade)');
  const colours = /^conic-gradient\((.+) calc\(var\(--pu-scenes-share\) \* 1turn\), (.+) 0\)$/.exec(decl(`${ring}::before`, 'background')!)!.slice(1);
  for (const theme of THEMES) {
    const map = context(sheets, theme, 'compact');
    for (const picture of ['#ffffff', '#808080', '#000000']) {
      const ground = over(parseColour(map.get('--pu-scenes-shade')!), parseColour(picture));
      const [part, rest] = colours.map((written) => over(written.startsWith('var(') ? colourOf(map, written.slice(4, -1)) : parseColour(written), ground));
      for (const [what, got] of [['the ring on its ground', contrast(rest!, ground)], ['the share on the ring', contrast(part!, rest!)]] as const) assert.ok(got >= 3, `${what}, over ${picture}, ${theme}: ${got.toFixed(2)}`);
    }
  }
  const breathing = blocks.flatMap((b) => b.decls.filter((d) => d.prop === 'animation' && d.value.startsWith('pu-breathe')).map((d) => [b.prelude, d.value]));
  assert.deepEqual(breathing, [['.pu-scenes__tile[data-open] .pu-scenes__share::before', 'pu-breathe var(--pu-duration-pulse) var(--pu-ease-colour) infinite alternate']]);
});

test('a name stands in the middle of its tile’s foot however little is left of it: the number alone when narrow, the length only when there is room', () => {
  assert.equal(decl('.pu-scenes__tile[data-narrow] .pu-scenes__name', 'display'), 'none');
  assert.equal(decl('.pu-scenes__length', 'display'), 'none');
  assert.equal(decl('.pu-scenes__tile[data-timed] .pu-scenes__length', 'display'), 'block');
  assert.deepEqual([decl('.pu-scenes__said', 'position'), decl('.pu-scenes__act-words', 'position')], ['sticky', 'sticky'], 'in view while its scene is');
  assert.deepEqual([decl('.pu-scenes__foot', 'flex-wrap'), decl('.pu-scenes__act-words', 'flex-wrap')], ['wrap', 'wrap'], 'fitted by the page, never by counting letters');
});

test('a film with no scenes says so in the middle of the whole view: the sheet is never narrower than it', () => {
  assert.equal(decl('.pu-scenes__sheet', 'min-width'), '100%');
  assert.deepEqual([decl('.pu-scenes__empty', 'position'), decl('.pu-scenes__empty', 'place-items')], ['absolute', 'center']);
});

test('a low timeline gives its height to the scenes: the map goes first, then the acts’ line, and the tiles never', () => {
  assert.equal(decl('.pu-scenes', 'container'), 'pu-scenes / size');
  assert.equal(decl('.pu-scenes', 'flex'), '1 1 var(--pu-scenes-height)', 'a height of its own where the timeline has none');
  const steps = blocks.filter((b) => b.path.some((p) => p.startsWith('@container'))).map((b) => [Number(/height < (\d+)px/.exec(b.path.find((p) => p.startsWith('@container'))!)![1]), b.prelude, b.decls.map((d) => `${d.prop}: ${d.value}`).join('; ')]);
  assert.deepEqual(steps, [
    [260, '.pu-scenes__map', 'display: var(--pu-desk-only)'],
    [208, '.pu-scenes__side', 'flex-wrap: nowrap'],
    [208, '.pu-scenes__chips', 'flex: none; overflow: visible'],
    [208, '.pu-scenes__map', 'display: var(--pu-desk-only)'],
    [146, '.pu-scenes__map', 'display: none'],
    [122, '.pu-scenes__acts', 'display: none'],
  ]);
});

test('what a finger is held on selects nothing and shows no callout; the strip and the map are moved by the hand, not by the page', () => {
  // Said of what hears the finger: of the strip and of the row of acts, not only of what is in them.
  for (const s of ['.pu-scenes__scroller', '.pu-scenes__chips', '.pu-scenes__key', '.pu-scenes__row', '.pu-minimap']) {
    assert.deepEqual([decl(s, 'user-select'), decl(s, '-webkit-user-select'), decl(s, '-webkit-touch-callout')], ['none', 'none', 'none'], s);
  }
  assert.deepEqual([decl('.pu-scenes__scroller', 'touch-action'), decl('.pu-minimap', 'touch-action')], ['none', 'none']);
  for (const s of ['.pu-scenes__key', '.pu-scenes__row']) assert.equal(decl(s, 'height'), 'max(28px, var(--pu-target))', s);
  assert.equal(decl('.pu-scenes__chip', 'height'), 'var(--pu-target)');
});

test('time runs left to right in every page, and words with numbers in them in their own direction', () => {
  assert.deepEqual([decl('.pu-scenes__scroller', 'direction'), decl('.pu-minimap', 'direction')], ['ltr', 'ltr']);
  for (const s of ['.pu-scenes__many', '.pu-scenes__found', '.pu-scenes__chosen > span', '.pu-scenes__act-holds']) assert.equal(decl(s, 'unicode-bidi'), 'plaintext', s);
});

test('the map’s window is as wide as the part in view, never under 6 px and never past the end; with all in view it is a quiet line', () => {
  assert.equal(decl('.pu-minimap__window', 'left'), 'min(var(--pu-minimap-from), 100% - 6px)');
  assert.equal(decl('.pu-minimap__window', 'width'), 'max(var(--pu-minimap-width), 6px)');
  assert.equal(decl('.pu-minimap__playhead', 'left'), 'min(var(--pu-minimap-at), 100% - 1px)');
  const still = '.pu-minimap[aria-disabled] > .pu-minimap__window';
  assert.deepEqual([decl(still, 'background'), decl(still, 'box-shadow'), decl(still, 'cursor')], ['none', 'inset 0 0 0 1px var(--pu-line)', 'inherit']);
  assert.deepEqual([decl('.pu-minimap', 'cursor'), decl('.pu-minimap__window', 'cursor'), decl('.pu-minimap[data-dragging]', 'cursor')], ['var(--pu-cursor-arrow)', 'var(--pu-cursor-grab)', 'var(--pu-cursor-grabbing)']);
});

test('a contrast theme: open, chosen and the keys each their own outline, the moment and what is ready in the system’s colours', () => {
  const tile = '.pu-scenes__tile';
  // On the edge drawn over the picture: an outline of the tile's own would lie under it.
  const seen = [decl(`${tile}::after`, 'outline', forced), decl(`${tile}[data-chosen]::after`, 'outline', forced), decl(`${tile}[data-open]::after`, 'outline', forced), decl(`.pu-scenes__strip:focus-visible ${tile}[data-active]::after`, 'outline', forced)];
  assert.deepEqual(seen, ['1px solid GrayText', '1px solid Highlight', '2px solid Highlight', '2px dashed Highlight']);
  assert.equal(decl(`${tile}[data-open]::after`, 'outline-offset', forced), '-2px', 'whole inside a tile that cuts off what is past its edge');
  assert.equal(decl('.pu-scenes__act[data-open]', 'outline', forced), '2px solid Highlight');
  for (const s of ['.pu-scenes__playhead', '.pu-scenes__flag', '.pu-minimap__playhead']) assert.deepEqual([decl(s, 'background', forced), decl(s, 'forced-color-adjust', forced)], ['Highlight', 'none'], s);
  assert.equal(decl('.pu-scenes__ready', 'background', forced), 'CanvasText');
  for (const on of ['', '.pu-scenes__tile[data-pictured] ']) assert.match(decl(`${on}.pu-scenes__share::before`, 'background', forced)!, /^conic-gradient\(CanvasText .+, GrayText 0\)$/, 'blank or over a still');
  assert.equal(decl('.pu-minimap:not([aria-disabled]) > .pu-minimap__window', 'outline', forced), '2px solid CanvasText');
});

test('under a picture, a scene’s words have room of their own and the tile’s inks, with no shade', () => {
  const under = '.pu-scenes[data-names="under"]';
  assert.equal(decl(`${under} .pu-scenes__picture`, 'bottom'), decl(`${under} .pu-scenes__tile > .pu-scenes__foot`, 'height'));
  assert.equal(decl(`${under} .pu-scenes__tile > .pu-scenes__foot`, 'background'), 'none');
  for (const ink of ['name', 'number', 'said']) assert.equal(decl(`${under} .pu-scenes__tile[data-pictured]`, `--pu-scenes-${ink}`), decl('.pu-scenes__tile', `--pu-scenes-${ink}`));
});

test('a tile is painted as one, not in turns with the others: in a zoom each of them moves each frame', () => {
  assert.equal(decl('.pu-scenes__tile', 'isolation'), 'isolate');
});
