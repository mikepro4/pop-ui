// The editor frame's CSS, read as text: what the browser checks found and what the craft rules ask of the edges, the
// rails, the fold button, the tabs and the bar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, selectors, type Block } from '../../scripts/styles/css.ts';
import { SCOPES, THEMES, colourOf, context } from '../../scripts/styles/contrast.ts';
import { contrast, over } from '../../scripts/styles/colour.ts';

const sheets = loadSheets();
const blocks = sheets.filter((s) => /components\/(shell|tabs|top-bar)\.css$/.test(s.file)).flatMap((s) => s.blocks);
const decl = (selector: string, prop: string, under?: RegExp): string | undefined => {
  for (const b of blocks)
    if (selectors(b.prelude).includes(selector) && (!under || b.path.some((p) => under.test(p)))) {
      const v = b.decls.find((d) => d.prop === prop)?.value;
      if (v !== undefined) return v;
    }
  return undefined;
};
const where = (prop: string, value: RegExp): Block[] => blocks.filter((b) => b.decls.some((d) => d.prop === prop && value.test(d.value)));

test('a fold moves only once the group has settled and never while an edge is held: the transition lives under data-moving alone', () => {
  const moving = where('transition', /inline-size/);
  assert.ok(moving.length > 0);
  for (const b of moving) assert.ok(b.path.some((p) => p.includes('[data-moving]:not([data-dragging])')), b.path.join(' > '));
});

test('on the way to it the rail is all of its slot, a ground that closes; what it holds stands at the outer edge', () => {
  assert.equal(decl('.pu-dock__rail', 'inset'), '0');
  for (const [side, inner] of [['start', 'end'], ['end', 'start']]) assert.equal(decl(`.pu-dock[data-side="${side}"] > .pu-dock__rail`, `padding-inline-${inner}`), 'calc(100% - var(--pu-rail))', side);
  // A foot's, at its top: its toggle where the head's was, what is beside it as tall as the rail.
  const foot = '.pu-dock[data-direction="column"] > .pu-dock__rail';
  assert.equal(decl(foot, 'align-items'), 'flex-start');
  assert.deepEqual([decl('& > .pu-dock__toggle', 'margin-block'), decl('& > .pu-dock__rail-body', 'block-size')], ['calc((var(--pu-rail) - var(--pu-iconbutton)) / 2)', 'var(--pu-rail)']);
});

test('what a side panel holds keeps the width it has open, folded and on the way there and back, and is as wide as its panel at rest', () => {
  // What the slot lacks of that width: the slot's own, not the room in a panel that may have padding or a border.
  assert.equal(decl('.pu-dock[data-direction="row"][data-side] > .pu-dock__body', 'container-type'), 'inline-size');
  for (const [side, inner] of [['start', 'end'], ['end', 'start']]) {
    const slot = `.pu-dock[data-direction="row"][data-side="${side}"]`;
    const held = '> .pu-dock__body > .pu-panel > *';
    const beyond = 'calc(100cqi - var(--pu-dock-open))';
    // Folded, and dragged to where it would fold.
    const shut = `${slot}:is([data-folded], [data-folding]) ${held}`;
    assert.deepEqual([decl(shut, `margin-inline-${inner}`), decl(shut, 'animation')], [beyond, 'none'], side);
    // The other two are how a body that scrolls keeps the scroll (base.css): this rule's would take the place of its own.
    assert.deepEqual(['animation', 'animation-timeline', 'animation-range', `margin-inline-${inner}`].map((prop) => decl(`${slot} ${held}`, prop)), [`pu-dock-holds-${side} var(--pu-duration-open), none, none, pu-keeps linear, pu-keeps-x linear`, 'auto, auto, auto, scroll(self y), scroll(self x)', 'normal, normal, normal, 0% 200%, 0% 200%', undefined], side);
    assert.deepEqual(blocks.filter((b) => b.path.includes(`@keyframes pu-dock-holds-${side}`) && b.decls.length).map((b) => [b.prelude.replace(/\s+/g, ' '), ...b.decls.map((d) => `${d.prop}: ${d.value}`)]), [['from, to', `margin-inline-${inner}: ${beyond}`]], side);
  }
});

test('the fold button keeps its size at the head’s start: a rule as heavy as the head’s first child’s, and later', () => {
  assert.equal(decl('&:first-child:not(.pu-panel__actions)', 'flex'), 'none');
});

test('the edge: a target in the gap, 12 px short of each end, 6 px (24 under touch), that the browser never scrolls with', () => {
  assert.equal(decl('.pu-dock__edge', 'touch-action'), 'none');
  assert.equal(decl('.pu-dock__edge', 'inset-block'), '12px');
  assert.equal(decl('.pu-dock__edge', 'inset-inline-end'), 'calc(-0.5 * (var(--pu-gap) + var(--pu-edge-hit)))');
  assert.equal(decl('.pu-group', '--pu-edge-hit'), '6px');
  assert.equal(decl('[data-density="touch"] .pu-group', '--pu-edge-hit'), '24px');
  assert.equal(decl(':root:not([data-density]) .pu-group', '--pu-rail', /pointer: coarse/), '52px');
  assert.equal(decl('.pu-dock__tag', 'background'), 'var(--pu-accent-fill)');
});

test('the phone bar’s title and its state are one 44 px target', () => {
  assert.equal(decl('& .pu-topbar__title', 'min-block-size'), 'var(--pu-target)');
  // The state lies over the name's button: a press goes through its words, and not through a control of its own there.
  assert.equal(decl('.pu-topbar__under', 'pointer-events'), 'none');
  assert.equal(decl('& :is(button, a[href], input, [role="button"])', 'pointer-events'), 'auto');
  // Each leaves the other its line, in the same terms: the name's own size over, the state's under.
  assert.equal(decl('.pu-topbar__under', 'margin-block-start'), 'calc(1.2 * var(--pu-type-title))');
  assert.equal(decl('&[data-under] > .pu-topbar__title', 'padding-block-end'), 'calc(1.2 * var(--pu-type-sm))');
});

test('the bar’s title leaves 2 px to what is pressed beside it: its margins take back less than the gap of 6', () => {
  assert.equal(decl('.pu-topbar__start', 'gap'), '6px');
  assert.equal(decl('.pu-topbar__title', 'margin-inline'), '-4px');
});

test('the slash of the bar’s path is seen, 3 to 1 or more, and is quieter than the place before it and the title after it', () => {
  for (const theme of THEMES)
    for (const scope of SCOPES) {
      const map = context(sheets, theme, scope).set('--slash', decl('.pu-topbar__slash', 'color')!);
      const on = colourOf(map, '--pu-ground-panel');
      const [slash, place, title] = ['--slash', '--pu-ink-3', '--pu-ink-1'].map((ink) => contrast(over(colourOf(map, ink), on), on)) as [number, number, number];
      assert.ok(slash >= 3 && slash < place && place < title, `${theme} ${scope}: ${[slash, place, title].map((n) => n.toFixed(2))}`);
    }
});

test('with no main menu, what stands first in the bar begins where the mark in its button does', () => {
  const first = [decl('.pu-topbar__menu', 'padding-inline'), decl('.pu-topbar__start > .pu-topbar__logo', 'padding-inline'), decl('.pu-topbar__start > .pu-topbar__place:first-child', 'padding-inline-start')];
  assert.deepEqual(first, ['4px', '4px', '4px']);
});

test('Add… off: 40%, GrayText in a contrast theme, and it answers neither the pointer nor a press', () => {
  assert.equal(decl('&[data-disabled]', 'opacity'), '0.4');
  const add = blocks.filter((b) => b.path.some((p) => p.includes('.pu-topbar__add')));
  for (const b of add) for (const sel of selectors(b.prelude)) if (/:(hover|active)/.test(sel)) assert.ok(sel.endsWith(':not([data-disabled])'), sel);
  assert.equal(decl('.pu-topbar__add[data-disabled]', 'color', /forced-colors/), 'GrayText');
});

test('a contrast theme: the edge in hand, the chosen tab and the rails keep the system’s colours', () => {
  const forced = blocks.filter((b) => b.path.some((p) => p.includes('forced-colors')));
  const has = (sel: string, prop: string, value: RegExp) => forced.some((b) => selectors(b.prelude).includes(sel) && b.decls.some((d) => d.prop === prop && value.test(d.value)));
  assert.ok(has('.pu-dock__edge:focus-visible', 'outline', /Highlight/));
  assert.ok(has('.pu-tabs__tab[data-chosen]', 'background', /Highlight/));
  assert.ok(has('.pu-dock__rail', 'border', /CanvasText/));
});

test('tabs in a panel’s head scroll (a wheel, a finger) instead of being cut, by a rule as heavy as the head’s and later; the fade goes at the end', () => {
  assert.equal(decl('.pu-panel__head > .pu-tabs:not(.pu-panel__actions)', 'overflow-x'), 'auto');
  const faded = where('mask-image', /linear-gradient/);
  assert.ok(faded.length > 0 && faded.every((b) => b.path.some((p) => p.includes(':not([data-end])'))));
});

test('a region nothing in it says is docked is drawn as it is', () => {
  assert.equal(decl('.pu-dock[data-loose]', 'display'), 'contents');
});

test('the size over an edge between two rows is as wide as its words at either side of the group: it is held at one end alone', () => {
  assert.equal(decl('.pu-dock[data-direction="column"] .pu-dock__tag', 'inset-inline'), '0 auto');
});
