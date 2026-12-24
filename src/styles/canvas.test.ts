// The look of CanvasView, SelectionBox and TurnHandle, read from their stylesheets: what a browser would show of them that
// a small DOM cannot (whose cursor wins, whether a ring is drawn, which way numbers read), and a contrast theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, selectors, type Block } from '../../scripts/styles/css.ts';

const sheets = loadSheets();
const of = (file: string): Block[] => sheets.find((s) => s.file === file)!.blocks;
const FORCED = '@media (forced-colors: active)';
const decl = (blocks: Block[], selector: string, prop: string, forced = false): string | undefined =>
  blocks.find((b) => b.path.includes(FORCED) === forced && selectors(b.prelude).includes(selector) && b.decls.some((d) => d.prop === prop))?.decls.find((d) => d.prop === prop)?.value;
const canvas = of('components/canvas.css');
const selection = of('components/selection.css');
const base = of('base.css');

test('the cursor over a picture is what the part marks: no rule of the parts’ own layer stands over the base’s', () => {
  for (const b of [...canvas, ...selection]) assert.ok(!b.decls.some((d) => d.prop === 'cursor'), `${b.file}: ${b.prelude} sets a cursor`);
  const turns = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'].map((way) => `turn-${way}`);
  const resizes = ['resize-ns', 'resize-ew', 'resize-nwse', 'resize-nesw'];
  for (const name of ['arrow', 'grab', ...resizes, ...turns]) assert.equal(decl(base, `[data-pu-cursor="${name}"]`, 'cursor'), `var(--pu-cursor-${name})`, name);
  for (const name of [...resizes, ...turns]) assert.equal(decl(base, `:root[data-pu-gesture="${name}"]`, '--pu-cursor-now'), `var(--pu-cursor-${name})`, `${name}, held`);
});

test('the ring is the keyboard’s: none where a press has brought it, in a contrast theme neither, where the box’s own line stays', () => {
  for (const b of selection) for (const s of selectors(b.prelude)) assert.ok(!s.includes(':focus-visible') || s.startsWith('.pu-canvas:not([data-by-press]) '), s);
  for (const part of ['.pu-selection', '.pu-turn__knob'])
    for (const forced of [false, true]) assert.match(decl(selection, `.pu-canvas:not([data-by-press]) ${part}:focus-visible`, 'outline', forced) ?? '', /solid (var\(--pu-accent\)|Highlight)$/, part);
  assert.equal(decl(selection, '.pu-selection', 'outline', true), 'var(--pu-selection-line) solid Highlight');
});

test('the ink round a locked thing has the ground of its theme outside it, so that no picture is of its colour: one, and each of several', () => {
  assert.equal(decl(selection, '.pu-selection[data-locked]', 'box-shadow'), '0 0 0 var(--pu-selection-line) var(--pu-ink-3), 0 0 0 calc(var(--pu-selection-line) + 1px) var(--pu-ground)');
  assert.deepEqual(['.pu-selection__lines[data-locked]', '.pu-selection__ground'].map((one) => decl(selection, one, 'stroke')), ['var(--pu-ink-3)', 'var(--pu-ground)']);
  assert.deepEqual(['.pu-selection__lines[data-locked]', '.pu-selection__ground'].map((one) => decl(selection, one, 'stroke', true)), ['GrayText', 'Canvas']);
  assert.equal(decl(selection, '.pu-selection__ground', 'stroke-width'), '2px');
});

test('a size and an angle read left to right in any page, and words of the application’s own by their letters', () => {
  assert.equal(decl(selection, '.pu-selection__readout', 'direction'), 'ltr');
  assert.equal(decl(selection, '.pu-selection__readout', 'unicode-bidi'), 'plaintext');
});

test('what has the keyboard by a press shows no ring round the whole of it: a picture’s area, and rulers over a picture of your own', () => {
  for (const [blocks, area] of [[canvas, '.pu-canvas'], [of('components/canvas-rulers.css'), '.pu-canvas-rulers']] as const)
    assert.deepEqual([decl(blocks, area, 'box-shadow'), decl(blocks, area, 'outline')], ['none', 'none'], area);
});

test('no words of a picture are selected by a press or a hold, but for those that are typed in on it', () => {
  const typed = canvas.find((b) => b.prelude.startsWith('.pu-canvas :is('))!;
  for (const prop of ['user-select', '-webkit-user-select']) {
    assert.equal(decl(canvas, '.pu-canvas', prop), 'none', prop);
    assert.equal(typed.decls.find((d) => d.prop === prop)?.value, 'text', prop);
  }
  assert.equal(typed.prelude, '.pu-canvas :is(input, textarea, [contenteditable]:not([contenteditable="false"]))');
});

test('the knob’s stalk goes from the top of the box’s line to the knob’s ring: neither is drawn over', () => {
  assert.equal(decl(selection, '.pu-selection > .pu-turn__stalk', '--pu-turn-from'), 'var(--pu-selection-line)');
  // From the box itself: the marks of a small one stand away from it, and the knob with them.
  assert.equal(decl(selection, '.pu-turn__stalk', 'bottom'), 'calc(100% + var(--pu-turn-from, 0px))');
  assert.equal(decl(selection, '.pu-turn__stalk', 'height'), 'calc(max(50%, var(--pu-selection-stand)) - 50% + var(--pu-turn-stalk) - var(--pu-turn-knob) / 2 - 1.5px - var(--pu-turn-from, 0px))');
  assert.equal(decl(selection, '.pu-turn__knob', 'bottom'), 'calc(50% + max(50%, var(--pu-selection-stand)) + var(--pu-turn-stalk) - var(--pu-turn-knob) / 2)');
  assert.equal(decl(selection, '.pu-turn__stalk', 'clip-path'), 'inset(0 -0.5px)', 'its dark edges are at its sides alone');
});
