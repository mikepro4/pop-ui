// The layers' stylesheet read as text: square rows with a real line along their top (the same at every state, the
// first row's room kept but unseen), a row's measures from the density scope, actions that keep their room, a true
// circle at the drop line's start, the lifted row's sideways move gone under less motion and reversed right to left,
// and an indicator for every state that matters in a contrast theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors, type Block } from '../../scripts/styles/css.ts';
import { PRELUDE, blockOf } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const blocks = sheets.find((s) => s.file === 'components/layers.css')!.blocks;
const rule = (selector: string, under?: string): Block[] =>
  blocks.filter((b) => selectors(b.prelude).includes(selector) && (under === undefined || b.path.includes(under)));
const decl = (selector: string, prop: string, under?: string): string | undefined => {
  for (const b of rule(selector, under)) for (const d of b.decls) if (d.prop === prop) return d.value;
  return undefined;
};

test('a row is square, its line a real top border of --pu-layers-row-line at every state, its height the scope’s', () => {
  assert.equal(decl('.pu-layerrow', 'border-radius'), '0');
  assert.equal(decl('.pu-layerrow', 'border-width'), 'var(--pu-hairline) 0 0', 'the top side only');
  assert.equal(decl('.pu-layerrow', 'border-style'), 'solid');
  assert.equal(decl('.pu-layerrow', 'border-color'), 'var(--pu-layers-row-line)');
  assert.equal(decl('.pu-layerrow', 'box-sizing'), 'border-box', 'the line inside the row’s height, so every row is as tall');
  assert.equal(decl('.pu-layerrow', 'block-size'), 'var(--pu-layerrow-h)');
  // No state changes the line or rounds the row.
  for (const b of blocks)
    if (b.path.some((p) => p.includes('pu-layerrow')))
      for (const d of b.decls) {
        if (d.prop === 'border-radius' && b.path.join(' ').includes('.pu-layerrow') && !b.path.join(' ').match(/__/)) assert.equal(d.value, '0', b.prelude);
      }
  const first = blocks.find((b) => b.prelude.includes('[aria-level="1"][aria-posinset="1"]'))!;
  assert.deepEqual(first.decls.map((d) => `${d.prop}: ${d.value}`), ['border-color: transparent'], 'the first row keeps the room, unseen');
});

test('the line is one token, the theme’s line by default, worked out wherever a theme or a scope is set', () => {
  const derived = props(blockOf(sheets, PRELUDE.derived));
  assert.equal(derived.get('--pu-layers-row-line'), 'var(--pu-line)');
});

test('every scope sets the row’s measures: 28, 32 and 52 px rows; 20, 20 and 44 px actions 2, 2 and 8 apart; shown at rest only under a finger', () => {
  const want = {
    compact: ['28px', '20px', '2px', 'hidden', '20px', '40px', '28px'],
    comfortable: ['32px', '20px', '2px', 'hidden', '20px', '40px', '28px'],
    touch: ['52px', '44px', '8px', 'visible', '44px', '52px', '44px'],
  } as const;
  for (const [scope, values] of Object.entries(want)) {
    const map = props(blockOf(sheets, PRELUDE[scope as keyof typeof want]));
    const names = ['--pu-layerrow-h', '--pu-layerrow-act', '--pu-layerrow-act-gap', '--pu-layerrow-acts', '--pu-layerrow-twist-hit', '--pu-layersrail-w', '--pu-layersrail-tile'];
    assert.deepEqual(names.map((n) => map.get(n)), [...values], scope);
  }
});

test('a layer, or an item of a list, is chosen at once and at once no longer: only the ground under a hand fades', () => {
  const lists = sheets.find((s) => s.file === 'components/lists.css')!.blocks;
  for (const [of, row, states] of [[blocks, '.pu-layerrow', ['[data-chosen]', '[data-holds]']], [lists, '.pu-listitem__row', ['[data-chosen]']]] as const) {
    const contrast = '@media (forced-colors: active)';
    const said = (prop: string, found: (b: Block) => boolean): string[] => of.filter(found).flatMap((b) => b.decls.filter((d) => d.prop === prop).map((d) => d.value));
    assert.deepEqual(said('transition', (b) => b.prelude === row && !b.path.includes(contrast)), ['background-color var(--pu-duration-fast) var(--pu-ease-colour)']);
    for (const state of states) {
      const own = (b: Block): boolean => b.path.at(-2) === row && selectors(b.prelude).includes(`&${state}`);
      assert.deepEqual(said('transition', own), ['none'], row + state);
      assert.match(said('background', own).join(), /^linear-gradient\(/, `${row}${state}: an image, which no transition of the ground holds back as it goes`);
      // An image is not among what a contrast theme takes away by itself.
      assert.match(said('background', (b) => selectors(b.prelude).includes(row + state) && b.path.includes(contrast)).join(), /^(none|Highlight)$/, `${row}${state} in a contrast theme`);
    }
  }
});

test('the actions keep their room at every state: hidden by visibility, never taken out of the flow', () => {
  assert.equal(decl('.pu-layerrow__act', 'visibility'), 'var(--pu-layerrow-acts)');
  for (const b of blocks) if (b.path.some((p) => p.includes('__act'))) assert.ok(!b.decls.some((d) => d.prop === 'display' && d.value === 'none'), b.prelude);
  assert.equal(decl('.pu-layerrow:hover:where(:not([data-settling])) .pu-layerrow__act', 'visibility'), 'visible');
});

test('what only tells stands in the room the hidden actions keep, and is hidden as they show: at a desk, not under a finger', () => {
  const after = blocks.find((b) => b.path.at(-2) === '&[data-yields]' && b.prelude === '&::after')!;
  assert.deepEqual(after.decls.map(({ prop, value }) => [prop, value]), [
    ['display', 'var(--pu-desk-only)'],
    ['margin-inline-end', 'calc(-2 * var(--pu-layerrow-act) - var(--pu-layerrow-act-gap) - var(--pu-space-1-5) - 3px)'],
    ['content', '""'],
  ]);
  for (const at of ['.pu-layerrow:hover:where(:not([data-settling]))', '.pu-layerrow:focus-visible']) {
    // Hidden where the actions are hidden at rest: where they always show it stands before them.
    assert.equal(decl(`${at} .pu-layerrow__marks[data-yields]`, 'visibility'), 'var(--pu-layerrow-acts)');
    assert.equal(decl(`${at} .pu-layerrow__act`, 'visibility'), 'visible');
  }
});

test('let go, a row is over the others on a ground nothing shows through, its shadow gone with the hand; no row on its way is lit by a pointer that stands still', () => {
  for (const part of ['.pu-layerrow', '.pu-layersrail__tile']) {
    const own = (state: string, prop: string): string | undefined => blocks.filter((b) => b.path.at(-2) === part && selectors(b.prelude).includes(`&${state}`)).flatMap((b) => b.decls).find((d) => d.prop === prop)?.value;
    assert.deepEqual(['z-index', 'background', 'box-shadow', 'transition'].map((prop) => own('[data-settling="held"]', prop)), ['var(--pu-z-raised)', 'var(--pu-ground-raised)', undefined, 'none'], part);
    assert.equal(own('[data-lifted]', 'box-shadow'), 'var(--pu-shadow-float)', part);
    assert.deepEqual([own(':hover:where(:not([data-settling]))', 'background'), own(':hover', 'background')], ['var(--pu-well)', undefined], part);
  }
});

test('under a finger an open lock is not on the row, whose name has its room; a closed one is, and the eye', () => {
  const act = blocks.filter((b) => b.prelude.includes('[data-act="lock"]:not([data-on])') && b.decls.some((d) => d.prop === 'display'));
  assert.deepEqual(act.map((b) => b.decls.find((d) => d.prop === 'display')!.value), ['var(--pu-desk-only)']);
  assert.ok(!blocks.some((b) => b.prelude.includes('[data-act="eye"]') && b.decls.some((d) => d.prop === 'display')));
  assert.deepEqual((['compact', 'comfortable', 'touch'] as const).map((scope) => props(blockOf(sheets, PRELUDE[scope])).get('--pu-desk-only')), ['block', 'block', 'none']);
});

test('hidden or locked by a group: the row drawn as a hidden one, the sign faint at rest and only while the row’s own switch is off', () => {
  for (const part of ['__name', '__kind']) assert.ok(rule(`.pu-layerrow:is([data-hidden], [data-hidden-by-group]) .pu-layerrow${part}`).length, part);
  for (const [group, act] of [['hidden', 'eye'], ['locked', 'lock']]) {
    const at = `.pu-layerrow[data-${group}-by-group] .pu-layerrow__act[data-act="${act}"]:not([data-on], :hover)`;
    assert.deepEqual([decl(at, 'opacity'), decl(at, 'visibility')], ['0.4', 'visible'], at);
  }
});

test('a long press holds the row: no selection, no callout; a swipe before the hold scrolls the list', () => {
  for (const s of ['.pu-layerrow', '.pu-layersrail__tile']) {
    assert.equal(decl(s, 'user-select'), 'none', s);
    assert.equal(decl(s, '-webkit-touch-callout'), 'none', s);
    assert.equal(decl(s, 'touch-action'), 'pan-y', s);
  }
  assert.equal(decl('.pu-layers__tree', 'touch-action'), 'pan-y');
  const scrolls = blocks.find((b) => b.path.some((p) => p.includes('.pu-layers__scroller')) && b.path.some((p) => p.includes('[data-scrolls]')));
  assert.equal(scrolls?.decls.find((d) => d.prop === 'overscroll-behavior')?.value, 'contain', 'its scroll never carries on to the page');
  assert.equal(decl('.pu-layers__scroller', 'overscroll-behavior'), undefined, 'grown in a sheet, a swipe carries on to the sheet');
});

test('less motion: a lifted row does not move sideways; right to left it moves the other way', () => {
  const still = rule('.pu-layerrow[data-lifted]', '@media (prefers-reduced-motion: reduce)');
  assert.equal(still[0]?.decls.find((d) => d.prop === 'translate')?.value, 'none');
  assert.ok(blocks.some((b) => b.prelude.includes('[data-lifted]:dir(rtl)') && b.decls.some((d) => d.prop === 'translate' && d.value.includes('-1'))));
});

test('a contrast theme: the chosen row and tile, the row a drop goes into or that is carried, and both drop lines show', () => {
  const forced = '@media (forced-colors: active)';
  assert.equal(decl('.pu-layerrow[data-chosen]', 'background', forced), 'Highlight');
  assert.equal(decl('.pu-layersrail__tile[data-chosen]', 'background', forced), 'Highlight');
  assert.match(decl('.pu-layerrow[data-into]', 'outline', forced) ?? '', /Highlight/);
  assert.match(decl('.pu-layerrow[data-lifted]', 'outline', forced) ?? '', /Highlight/);
  assert.equal(decl('.pu-layers__drop', 'background', forced), 'Highlight');
  assert.equal(decl('.pu-layersrail__drop', 'background', forced), 'Highlight');
});

test('the sign of a layer that has keys has no edge, so on its row and on the folded rail it takes the darker key colour, measured with the tokens', () => {
  assert.equal(decl('.pu-layerrow__keyed', 'color'), 'var(--pu-timeline-key-mark)');
  assert.equal(decl('&[data-mark="keyed"]', 'background'), 'var(--pu-timeline-key-mark)');
});

test('a layer’s share: the ring in the ink of the spinner it follows; round a tile’s picture, 2 px clear of it', () => {
  assert.equal(decl('.pu-layerrow__waiting', 'color'), 'var(--pu-ink-2)');
  assert.equal(decl('.pu-layersrail__waiting', 'color'), 'var(--pu-ink-2)');
  for (const side of ['inline-size', 'block-size']) assert.equal(decl('& > .pu-ring', side), 'calc(var(--pu-layersrail-inner) + 4px)');
});
