// The look of SpringPad and StaggerPad, read from their stylesheets: their measures in each scope, marks that can be
// seen on every ground, nothing eased or scaled that follows the hand, time that runs left to right in every language,
// one look at a desk and under a finger, and a contrast theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrast, over } from '../../scripts/styles/colour.ts';
import { PRELUDE, SCOPES, THEMES, blockOf, colourOf, context } from '../../scripts/styles/contrast.ts';
import { loadSheets, props, selectors } from '../../scripts/styles/css.ts';

const sheets = loadSheets();
const blocks = sheets.filter((s) => s.file === 'components/spring-pad.css' || s.file === 'components/stagger-pad.css').flatMap((s) => s.blocks);
const FORCED = '@media (forced-colors: active)';
/** What a rule of theirs says, outside any at-rule but `under`. */
const decl = (selector: string, prop: string, under: string | null = null): string | undefined =>
  blocks.find((b) => b.path.filter((p) => /^@(media|container)/.test(p)).join() === (under ?? '') && selectors(b.prelude).includes(selector) && b.decls.some((d) => d.prop === prop))?.decls.find((d) => d.prop === prop)?.value;

test('every scope sets the measures of the bars and of the pace’s square; the picture of a spring keeps 320 by 150', () => {
  for (const [scope, bar, pad] of [['compact', '4px', '150px'], ['comfortable', '4px', '150px'], ['touch', '6px', '200px']] as const) {
    const map = props(blockOf(sheets, PRELUDE[scope]));
    assert.deepEqual([map.get('--pu-staggerpad-bar'), map.get('--pu-staggerpad-pad')], [bar, pad], scope);
  }
  const fixed = props(blockOf(sheets, PRELUDE.raw));
  assert.deepEqual(['--pu-staggerpad-bar-gap', '--pu-springpad-graph', '--pu-springpad-dot'].map((name) => fixed.get(name)), ['2px', '150px', '7px']);
  assert.equal(decl('.pu-springpad__graph', 'aspect-ratio'), '320 / 150');
  // Twice its height in a wide place; and on a phone turned the rest of the pad is in view with it.
  assert.equal(decl('.pu-springpad__graph', 'max-height'), 'min(calc(var(--pu-springpad-graph) * 2), var(--pu-springpad-graph-most))');
  assert.equal(fixed.get('--pu-springpad-graph-most'), '60svh', 'of the window at its smallest: a keyboard does not change it');
  assert.equal(decl('.pu-springpad__dot', 'corner-shape'), 'round', 'the dot is a true circle');
});

test('a spring’s curve, its marks and a stagger’s bars are seen on every ground they stand on: 3 to 1 and more', () => {
  for (const theme of THEMES)
    for (const scope of SCOPES) {
      const map = context(sheets, theme, scope);
      for (const ground of ['--pu-ground-panel', '--pu-ground-sheet', '--pu-ground-raised']) {
        const floor = colourOf(map, ground);
        const box = over(colourOf(map, '--pu-bezierpad-box'), floor);
        const seen = (name: string, on = floor): number => contrast(over(colourOf(map, name), on), on);
        for (const ink of ['--pu-staggerpad-bar-ink', '--pu-ink-3']) assert.ok(seen(ink) >= 3, `${ink} on ${ground}, ${theme}: ${seen(ink)}`);
        for (const ink of ['--pu-ink-1', '--pu-key', '--pu-accent']) assert.ok(seen(ink, box) >= 3, `${ink} on the picture on ${ground}, ${theme}: ${seen(ink, box)}`);
        // The key colour as it is read, not as a diamond held by its edge: these have none.
        for (const [part, prop] of [['.pu-springpad__settles', 'stroke'], ['.pu-springpad__dot', 'background']] as const) assert.equal(decl(part, prop), 'var(--pu-key)', part);
        assert.ok(contrast(over(colourOf(map, '--pu-ink-1'), floor), over(colourOf(map, '--pu-staggerpad-bar-ink'), floor)) > 1.5, 'the bar in hand stands out of the others');
      }
    }
});

test('the stored spelling is in the figures’ face, and stands on the foot of the words before it', () => {
  assert.equal(decl('.pu-springpad__spelling', 'font-family'), 'var(--pu-font-mono)');
  // A line of its own height would be laid by its own face: half a pixel over the others.
  assert.equal(decl('.pu-springpad__spelling', 'line-height'), '1');
  assert.equal(decl('.pu-springpad__read', 'line-height'), '16px');
});

test('a spring’s line has the room of its widest, whatever it says, and the button on the key a line of its own: nothing under the pad moves', () => {
  // Its room is a line of no height, never seen, that does not wrap.
  const room = ':is(.pu-springpad__fact, .pu-springpad__stored)::after';
  assert.deepEqual(['content', 'height', 'overflow', 'white-space', 'visibility'].map((prop) => decl(room, prop)), ['attr(data-room)', '0', 'hidden', 'nowrap', 'hidden']);
  assert.equal(decl('.pu-springpad__stored::after', 'font-family'), decl('.pu-springpad__spelling', 'font-family'), 'measured in the face it is written in');
  // The facts and the sentence in their stead stand one over the other, and the one that is not said keeps its room.
  assert.equal(decl('.pu-springpad__facts', 'grid-area'), '1 / 1');
  assert.equal(decl('.pu-springpad__note', 'grid-area'), '1 / 1');
  assert.equal(decl('.pu-springpad__says > [hidden]', 'visibility'), 'hidden');
  // A spelling longer than any spring's is cut at the end of its line and asks for no room.
  assert.deepEqual(['contain', 'overflow', 'text-overflow', 'white-space'].map((prop) => decl('.pu-springpad__line', prop)), ['inline-size', 'hidden', 'ellipsis', 'nowrap']);
  // It is written left to right, and stands beside the facts where the page runs the other way.
  assert.deepEqual([decl('.pu-springpad__line', 'direction'), decl('.pu-springpad__line:dir(rtl)', 'text-align')], ['ltr', 'right']);
  assert.equal(decl('.pu-springpad__key', 'min-height'), 'var(--pu-button-h)');
  // At the line's end and no farther: a section cuts what hangs past its rows, the button's ground with it.
  assert.deepEqual(['margin-inline-start', 'margin-inline', 'margin-inline-end', 'margin-right'].map((prop) => decl('.pu-springpad__settle', prop)), ['auto', undefined, undefined, undefined]);
});

test('a pad that is off is dimmed whole: what it draws and what it says; its controls dim themselves', () => {
  assert.equal(decl('.pu-springpad[data-disabled] :is(.pu-springpad__graph, .pu-springpad__says, .pu-springpad__stored)', 'opacity'), '0.4');
  assert.equal(decl('.pu-staggerpad[data-disabled] :is(.pu-staggerpad__title, .pu-staggerpad__paces, .pu-staggerpad__starts, .pu-staggerpad__mixed, .pu-staggerpad__read)', 'opacity'), '0.4');
});

test('the numbers of a pad that is off are dimmed once: by the pad, and no more by themselves', () => {
  const all = sheets.flatMap((s) => s.blocks);
  const opacity = (selector: string): string | undefined => all.find((b) => selectors(b.prelude).includes(selector) && b.decls.some((d) => d.prop === 'opacity'))?.decls.find((d) => d.prop === 'opacity')?.value;
  // Alone each dims itself.
  assert.deepEqual([opacity('.pu-dialfield__readout[aria-disabled="true"]'), opacity('.pu-value[data-state="disabled"]')], ['0.4', '0.4']);
  assert.equal(opacity('.pu-bezierpad[data-disabled]'), '0.4');
  assert.equal(opacity('.pu-bezierpad[data-disabled] :is(.pu-dialfield__readout, .pu-value)'), '1');
});

test('nothing that follows the hand eases or scales', () => {
  for (const part of ['.pu-springpad__curve', '.pu-springpad__dot', '.pu-springpad__feels', '.pu-springpad__settles', '.pu-staggerpad__bar', '.pu-staggerpad__spread', '.pu-staggerpad__tag', '.pu-staggerpad__ticks']) assert.equal(decl(part, 'transition'), undefined, part);
  assert.ok(blocks.every((b) => b.decls.every((d) => d.prop !== 'scale' && d.prop !== 'transform' && d.prop !== 'animation')));
});

test('time runs left to right in every language; a finger’s up and down over the picture and the bars is the page’s', () => {
  assert.equal(decl('.pu-springpad__graph', 'direction'), 'ltr');
  assert.equal(decl('.pu-staggerpad__starts', 'direction'), 'ltr');
  for (const part of ['.pu-springpad__graph', '.pu-staggerpad__bars']) assert.equal(decl(part, 'touch-action'), 'pan-y', part);
  assert.equal(decl('.pu-staggerpad__bars', 'min-height'), 'var(--pu-target)', 'two pieces still have a finger’s height');
});

test('the words of the order are never cut: in one line where they fit, three and two where they do not, two a line in the narrowest place', () => {
  const track = '.pu-staggerpad .pu-segmented__track';
  const columns = (under: string | null = null): string | undefined => decl(track, 'grid-template-columns', under);
  // Of one width where the longest fits so; between, the longest is wider. None can hang over the edge.
  assert.equal(columns('@container (min-width: 36em)'), 'repeat(5, minmax(0, 1fr))');
  assert.equal(columns('@container (min-width: 27em)'), 'repeat(5, auto)');
  assert.equal(columns('@container (min-width: 22em)'), 'repeat(3, minmax(0, 1fr))');
  assert.equal(columns('@container (min-width: 18em)'), 'repeat(3, auto)');
  assert.equal(columns(), 'repeat(2, minmax(0, 1fr))');
  // One line or two, each is as tall as every segment.
  assert.deepEqual(['grid-auto-flow', 'grid-auto-rows', 'height'].map((prop) => decl(track, prop)), ['row', 'calc(var(--pu-value-height) - 2 * var(--pu-segmented-inset))', 'auto']);
  // What stands beside what is counted in the letters of the small words, so a finger's larger ones need more room.
  assert.equal(decl('.pu-staggerpad', 'font-size'), 'var(--pu-type-sm)');
  for (const b of blocks) for (const p of b.path) if (p.startsWith('@container')) assert.match(p, /^@container \(min-width: \d+em\)$/);
});

test('beside the gap nothing moves as the stagger changes: the line has the room of its widest, and the button for a new order its own', () => {
  const [says, room] = ['.pu-staggerpad__says', '.pu-staggerpad__read::after'];
  assert.deepEqual([decl(says, 'grid-area'), decl(room, 'grid-area')], ['1 / 1', '1 / 1'], 'one over the other');
  assert.deepEqual([decl(room, 'content'), decl(room, 'visibility'), decl(room, 'height')], ['attr(data-room)', 'hidden', undefined], 'as many lines as the widest asks for');
  assert.equal(decl('.pu-staggerpad__spacing', 'grid-template-columns'), 'minmax(0, 1fr) calc(9px + var(--pu-iconbutton))');
  assert.equal(decl('.pu-staggerpad__spacing', 'grid-template-columns', '@container (min-width: 33em)'), '140px minmax(0, 1fr) calc(9px + var(--pu-iconbutton))');
  // The first of its lines is level with the button, which is at the top as well.
  assert.deepEqual([decl('.pu-staggerpad__read', 'align-self'), decl('.pu-staggerpad__read', 'padding-top')], ['start', 'calc((var(--pu-iconbutton) - 16px) / 2)']);
  assert.equal(decl('.pu-staggerpad__again', 'align-self'), 'start');
  // Its divider, the room after it, and the button.
  assert.deepEqual([decl('.pu-staggerpad__divider', 'width'), decl('.pu-staggerpad__again', 'gap')], ['1px', '8px']);
});

test('a piece that takes no time is seen: a bar is 4 px wide at the least, and a tick a pixel, the last one whole', () => {
  assert.equal(decl('.pu-staggerpad__bar', 'min-width'), '4px');
  assert.deepEqual(['width', 'min-width'].map((prop) => decl('.pu-staggerpad__starts[data-form="ticks"] .pu-staggerpad__bar', prop)), ['1px', '0']);
  assert.equal(decl('.pu-staggerpad__ticks', 'overflow'), 'visible');
});

test('the curve’s numbers have the room of four decimals and a sign: two a row, four where they fit, in a column that grows with their letters', () => {
  const numbers = '.pu-staggerpad__pace .pu-bezierpad__numbers';
  assert.equal(decl(numbers, 'grid-template-columns'), 'repeat(2, minmax(0, 1fr))');
  assert.equal(decl(numbers, 'grid-template-columns', '@container (min-width: 37em)'), 'repeat(4, minmax(0, 1fr))');
  // The room of the rows they take is kept while a spring, or several staggers, has none to write.
  assert.deepEqual([decl(numbers, 'min-height'), decl(numbers, 'min-height', '@container (min-width: 37em)')], ['calc(var(--pu-value-height) * 2 + 6px)', 'var(--pu-value-height)']);
  assert.equal(decl('.pu-staggerpad__body', 'grid-template-columns', '@container (min-width: 47em)'), 'calc(200em / 11) minmax(0, 1fr)');
});

test('the gap’s row has no key’s slot at a desk nor under a finger, and its spread is said by the pad alone', () => {
  for (const row of ['.pu-staggerpad__spacing .pu-value-row__grid', '.pu-staggerpad__spacing .pu-value-row[data-dial] .pu-value-row__grid']) {
    assert.equal(decl(row, 'grid-template-areas'), '"head control"', row);
    assert.equal(decl(row, 'min-height'), 'var(--pu-target)', `${row}: as tall as the numbers beside it`);
  }
  assert.equal(decl('.pu-staggerpad__spacing .pu-value-row__about', 'display'), 'none');
});

test('a contrast theme: the curve, the marks, the bars and the tag are drawn in the system’s colours', () => {
  assert.equal(decl('.pu-springpad__curve', 'stroke', FORCED), 'CanvasText');
  assert.equal(decl('.pu-springpad__feels', 'stroke', FORCED), 'Highlight');
  assert.equal(decl('.pu-springpad__settles', 'stroke', FORCED), 'CanvasText');
  assert.equal(decl('.pu-springpad__dot', 'background', FORCED), 'Highlight');
  assert.equal(decl('.pu-staggerpad__bar', 'background', FORCED), 'CanvasText', 'a piece is not off');
  assert.equal(decl('.pu-staggerpad__bar:is([data-over], [data-chosen])', 'background', FORCED), 'Highlight');
  assert.equal(decl('.pu-staggerpad__bars:not([aria-disabled]):focus-visible .pu-staggerpad__bar[data-chosen]', 'outline-color', FORCED), 'Highlight');
  assert.equal(decl('.pu-staggerpad__ticks', 'stroke', FORCED), 'CanvasText');
  assert.deepEqual([decl('.pu-staggerpad__tag', 'background', FORCED), decl('.pu-staggerpad__tag', 'color', FORCED)], ['Highlight', 'HighlightText']);
});
