// The stylesheets of what stands on a timeline's moments, read as text: Markers, with the span that loops, and Beats.
// The measures its script counts by are the sheet's; a name is read on every hue, at rest, hovered and chosen, in both
// themes; a grip is as large as its scope says; what is seen in colour is seen without it; one paint for any number of
// beats; and each keeps its shapes in a contrast theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrast, over, parseColour, toOklab, type Rgba } from '../../scripts/styles/colour.ts';
import { colourOf, context, resolve, SCOPES, THEMES } from '../../scripts/styles/contrast.ts';
import { loadSheets, selectors, type Block } from '../../scripts/styles/css.ts';
import { NUB_PX } from '../react/markers-model.ts';

const sheets = loadSheets();
const of = (file: string): Block[] => sheets.find((s) => s.file === `components/${file}.css`)!.blocks;
/** What the rule of `where` declares of `prop`: outside every media query, or inside the one that says `under`. */
const decl = (file: string, where: string, prop: string, under?: string): string | undefined =>
  of(file)
    .filter((b) => selectors(b.prelude).includes(where) && (under ? b.path.some((p) => p.includes(under)) : !b.path.some((p) => p.startsWith('@media'))))
    .flatMap((b) => b.decls)
    .findLast((d) => d.prop === prop)?.value;
const TAB = '.pu-markers__tab';
/** A mark: a flag without the room for its word, until it has the keyboard. */
const NUB = `.pu-markers__flag[data-nub] ${TAB}:not(:focus-visible)`;
/** A name without a hue. */
const BARE = `:not([data-pu-kind-hue], [data-nub]) ${TAB}`;
const FORCED = 'forced-colors';

test('a mark is as wide in the sheet as the script counts it, and a name ends before the next flag, whatever stands before it', () => {
  const map = context(sheets, 'dark', 'compact');
  assert.equal(map.get('--pu-markers-nub'), `${NUB_PX}px`);
  assert.equal(decl('markers', NUB, 'width'), 'calc(var(--pu-markers-nub) - 2px)');
  const most = decl('markers', TAB, 'max-width')!;
  assert.match(most, /^max\(0px, min\(var\(--pu-markers-most\), calc\(var\(--pu-markers-room\) \* var\(--pu-timeline-pps\)/);
  assert.match(most, /- var\(--pu-markers-step\) \* var\(--pu-markers-nub\) - var\(--pu-markers-aside\) - 2px\)\)\)$/);
  // Its place and its width are of the same terms, on either side of its line.
  for (const [where, side] of [[TAB, 'left'], ['.pu-markers__flag[data-before] .pu-markers__tab', 'right']] as const)
    assert.equal(decl('markers', where, side), 'calc(var(--pu-markers-step) * var(--pu-markers-nub) + var(--pu-markers-aside))');
});

test('a marker’s name is read on its own hue and without one, at rest, hovered and chosen, in both themes', () => {
  const low: string[] = [];
  const atRest: number[] = [];
  for (const theme of THEMES) {
    const map = context(sheets, theme, 'compact');
    const col = (value: string): Rgba => parseColour(resolve(map, value));
    const words = decl('markers', TAB, 'color')!;
    const ground = decl('markers', TAB, 'background')!;
    const tints: [string, string][] = [
      ['at rest', map.get('--pu-markers-tint')!],
      ['hovered', decl('markers', `${TAB}:hover`, '--pu-markers-tint')!],
      ['chosen', decl('markers', '.pu-markers__flag[data-chosen] .pu-markers__tab', '--pu-markers-tint')!],
    ];
    assert.deepEqual(tints.map(([, tint]) => tint), ['22%', '30%', '38%'], 'a step brighter each');
    for (let n = 1; n <= 7; n += 1) {
      map.set('--pu-kind', `var(--pu-kind-${n})`);
      for (const [state, tint] of tints) {
        map.set('--pu-markers-tint', tint);
        const ratio = contrast(col(words), col(ground));
        if (state === 'at rest' && theme === 'dark') atRest.push(ratio);
        if (ratio < 4.5) low.push(`${theme}, hue ${n}, ${state}: ${ratio.toFixed(2)}`);
      }
    }
    // Without a hue: the inks on the well, hovered, and on the fill of what is chosen.
    const panel = colourOf(map, '--pu-ground-panel');
    for (const [ink, fill] of [['--pu-ink-2', '--pu-well'], ['--pu-ink-2', '--pu-well-hover'], ['--pu-ink-1', '--pu-fill-chosen']] as const) {
      const on = over(colourOf(map, fill), panel);
      const ratio = contrast(over(colourOf(map, ink), on), on);
      if (ratio < 4.5) low.push(`${theme}, ${ink} on ${fill}: ${ratio.toFixed(2)}`);
    }
  }
  assert.deepEqual(low, []);
  // A mark that has the keyboard has its word, and the ground of a word.
  assert.equal(decl('markers', `${NUB} .pu-markers__name`, 'display'), 'none');
  assert.equal(decl('markers', '.pu-markers__flag .pu-markers__tab:focus-visible', 'max-width'), 'var(--pu-markers-most)');
  assert.ok(of('markers').every((b) => selectors(b.prelude).every((one) => !one.includes('[data-nub] ') || one.includes(':not(:focus-visible)'))), 'nothing of a mark is said of one with the keyboard');
  assert.ok(Math.min(...atRest) >= 7.5, `the least at rest in the dark is ${Math.min(...atRest).toFixed(2)}`);
});

test('a flag’s line, its mark and the grips are seen on the ruler, and the shade tells the lanes outside the loop, in both themes', () => {
  const low: string[] = [];
  for (const theme of THEMES) {
    const map = context(sheets, theme, 'compact');
    const panel = colourOf(map, '--pu-ground-panel');
    const seen = (what: string, ink: string): void => {
      const ratio = contrast(over(parseColour(resolve(map, ink)), panel), panel);
      if (ratio < 3) low.push(`${theme}, ${what}: ${ratio.toFixed(2)}`);
    };
    for (const kind of [undefined, 1, 2, 3, 4, 5, 6, 7]) {
      if (kind) map.set('--pu-kind', `var(--pu-kind-${kind})`);
      seen(`the line of ${kind ?? 'no hue'}`, decl('markers', '.pu-markers__line', 'background')!);
      seen(`the end of ${kind ?? 'no hue'}`, decl('markers', '.pu-markers__end', 'background')!);
    }
    seen('a grip', decl('markers', '.pu-workarea__grip', 'background')!);
    // A mark, with a hue or in the ink: seen at rest, whole as it is hovered and as it is chosen, and then taller too.
    const chosen = NUB.replace('[data-nub]', '[data-nub][data-chosen]');
    assert.deepEqual([NUB, `${NUB}:hover`, chosen].map((where) => decl('markers', where, '--pu-markers-tint')), ['var(--pu-markers-mark)', '100%', '100%']);
    assert.deepEqual([NUB, chosen, TAB].map((where) => decl('markers', where, 'height')), ['10px', '14px', '14px']);
    for (const kind of [undefined, 1, 2, 3, 4, 5, 6, 7]) {
      if (kind) map.set('--pu-kind', `var(--pu-kind-${kind})`);
      else map.delete('--pu-kind');
      map.set('--pu-markers-tint', map.get('--pu-markers-mark')!);
      seen(`the mark of ${kind ?? 'no hue'}`, decl('markers', TAB, 'background')!);
    }
    // The shade is nothing to find, but a step in lightness the eye tells apart where the two meet.
    const step = toOklab(panel)[0] - toOklab(over(colourOf(map, '--pu-workarea-shade'), panel))[0];
    assert.ok(step >= 0.02, `${theme}: ${step.toFixed(3)}`);
  }
  assert.deepEqual(low, []);
});

test('a grip and a swatch are the size of their scope: 5 × 12 px and 20 at a desk, 6 × 20 and 44 under a finger, where they stand four in a row', () => {
  const size = (scope: (typeof SCOPES)[number]): (string | undefined)[] => ['--pu-workarea-grip', '--pu-workarea-grip-h', '--pu-markers-swatch', '--pu-markers-hues'].map((name) => context(sheets, 'dark', scope).get(name));
  assert.deepEqual(size('compact'), ['5px', '12px', '20px', '8']);
  assert.deepEqual(size('comfortable'), size('compact'));
  assert.deepEqual(size('touch'), ['6px', '20px', '44px', '4']);
  for (const grip of ['.pu-markers__end', '.pu-workarea__grip']) {
    assert.equal(decl('markers', grip, 'width'), 'var(--pu-workarea-grip)');
    assert.equal(decl('markers', grip, 'height'), 'var(--pu-workarea-grip-h)');
    assert.equal(decl('markers', grip, 'border-radius'), '2px 2px 0 0');
    assert.equal(decl('markers', `${grip}::before`, 'inset'), '-3px -4px 0', 'and wider than that to the pointer');
  }
  assert.equal(decl('markers', '.pu-markerpopover__hues', '--pu-swatch-size'), 'var(--pu-markers-swatch)');
  // As a key's popover: one width at a desk, the sheet's under a finger.
  assert.equal(decl('markers', '.pu-markerpopover', 'width'), decl('timeline', '.pu-keypopover', 'width'));
  assert.equal(decl('markers', '.pu-sheet .pu-markerpopover', 'width'), '100%');
  // A swatch at an end, chosen and under the keyboard, has rings 7.5 px out: they stand in the popover's own inset.
  const body = '.pu-popover__body:has(> .pu-markerpopover)';
  assert.equal(decl('markers', body, 'padding'), 'var(--pu-focus-width) var(--pu-panel-pad) var(--pu-panel-pad)');
  assert.equal(decl('markers', body, 'margin'), 'calc(-1 * var(--pu-focus-width)) calc(-1 * var(--pu-panel-pad)) calc(-1 * var(--pu-panel-pad))');
  for (const scope of SCOPES) assert.ok(parseFloat(resolve(context(sheets, 'dark', scope), 'var(--pu-panel-pad)')) >= 7.5, scope);
});

test('only what can be taken hold of hears the pointer: the browser scrolls the rows from it, and nothing from a cut, which is the ruler’s', () => {
  assert.equal(decl('markers', '.pu-markers', 'pointer-events'), 'none');
  assert.equal(decl('markers', '.pu-markers [data-pu-moment]', 'pointer-events'), 'auto');
  assert.equal(decl('markers', '.pu-markers [data-pu-moment]', 'touch-action'), 'pan-y');
  assert.equal(decl('beats', '.pu-beats__cut', 'touch-action'), 'none');
  assert.equal(decl('beats', '.pu-beats__cut::before', 'inset'), '-2px -4px', 'two pixels to look at, ten to the pointer');
});

test('two dashed lines for every beat there is, a bar’s stronger than its beat’s, both by the pixels a second, and the beats gone where they have no room', () => {
  assert.equal(decl('beats', '.pu-beats__bar', 'stroke'), 'var(--pu-beats-bar)');
  assert.equal(decl('beats', '.pu-beats__line', 'stroke'), 'var(--pu-beats-line)');
  assert.equal(decl('beats', '.pu-beats__bar', 'stroke-dasharray'), '1px calc(var(--pu-timeline-pps) * var(--pu-beats-step) * var(--pu-beats-bars) - 1px)');
  assert.equal(decl('beats', '.pu-beats__line', 'stroke-dasharray'), '1px calc(var(--pu-timeline-pps) * var(--pu-beats-step) - 1px)');
  assert.equal(decl('beats', '.pu-beats__line', 'stroke-dashoffset'), 'calc(-1 * var(--pu-timeline-pps) * var(--pu-beats-phase))');
  // Its thickness is reckoned from the diagonal, which is no shorter than the lanes are tall: half of it lies over them.
  for (const line of ['.pu-beats__line', '.pu-beats__bar']) assert.ok(Number.parseFloat(decl('beats', line, 'stroke-width')!) / 100 / Math.SQRT2 / 2 >= 1, line);
  assert.equal(decl('beats', '.pu-beats__grid[data-thin] > .pu-beats__line', 'display'), 'none');
  // Quieter than the timeline's own line, and a bar's stronger than a beat's.
  const map = context(sheets, 'dark', 'compact');
  assert.ok(colourOf(map, '--pu-beats-bar').a > colourOf(map, '--pu-beats-line').a);
});

test('a cut on the beat and one off it differ by shape as well as colour: a dot that is filled, or hollow', () => {
  assert.equal(decl('beats', '.pu-beats__cut::after', 'background'), undefined);
  assert.equal(decl('beats', '.pu-beats__cut::after', 'border'), '1.5px solid var(--pu-warning)');
  assert.equal(decl('beats', '.pu-beats__cut[data-on]::after', 'background'), 'var(--pu-success)');
  assert.equal(decl('beats', '.pu-beats__cut[data-on]::after', 'background', FORCED), 'CanvasText');
  assert.equal(decl('beats', '.pu-beats__cut::after', 'background', FORCED), undefined);
});

test('a contrast theme: an edge round each name and the chosen one Highlight, with a hue or without; a ring outside what has the keyboard; the loop’s ends drawn through the lanes, not a shade', () => {
  const bare = `.pu-markers__flag${BARE}`;
  const chosen = '.pu-markers__flag[data-chosen]';
  // Whatever outranks the plain rule outside a contrast theme is said again in it.
  for (const where of [TAB, bare, `${bare}:hover`]) {
    assert.equal(decl('markers', where, 'outline', FORCED), '1px solid ButtonText', where);
    assert.equal(decl('markers', where, 'background', FORCED), 'ButtonFace', where);
  }
  for (const where of [`${chosen} ${TAB}`, `${chosen}${BARE}`]) {
    assert.equal(decl('markers', where, 'background', FORCED), 'Highlight', where);
    assert.equal(decl('markers', where, 'color', FORCED), 'HighlightText', where);
  }
  for (const where of ['.pu-markers__flag .pu-markers__tab:focus-visible', '.pu-markers__end:focus-visible', '.pu-workarea__grip:focus-visible']) {
    assert.equal(decl('markers', where, 'outline', FORCED), '2px solid Highlight', where);
    assert.equal(decl('markers', where, 'outline-offset', FORCED), '1px', where);
  }
  for (const line of ['.pu-markers__line', '.pu-markers__lane', '.pu-markers__end', '.pu-workarea__grip']) assert.equal(decl('markers', line, 'background', FORCED), 'CanvasText', line);
  assert.match(decl('markers', '.pu-workarea::before', 'background', FORCED)!, /CanvasText/);
  assert.equal(decl('markers', '.pu-timeline__count[data-covered]', 'color'), 'transparent');
  assert.equal(decl('markers', '.pu-timeline__count[data-covered]', 'forced-color-adjust', FORCED), 'none', 'a covered number is not seen there either');
  assert.equal(decl('markers', '.pu-workarea__shade[data-pu-loop]', 'background', FORCED), 'linear-gradient(GrayText, GrayText) 100% 0 / 1px 100% no-repeat', 'where the first shade ends');
  assert.equal(decl('markers', '.pu-workarea__shade[data-pu-loop="after"]', 'background-position-x', FORCED), '0', 'and the second begins');
});

test('the playhead is one line from its flag down: through the ruler, whatever its height, and then the lanes', () => {
  const flag = (prop: string): string | undefined => decl('timeline', '.pu-timeline__flag', prop);
  const stem = (prop: string): string | undefined => decl('timeline', '.pu-timeline__flag::after', prop);
  assert.deepEqual([flag('top'), stem('top'), stem('height')], ['5px', '100%', 'calc(var(--pu-timeline-ruler) - 5px - var(--pu-timeline-pill))'], 'to the ruler’s foot');
  assert.deepEqual([stem('left'), stem('width'), stem('margin-left'), stem('background')], ['50%', decl('timeline', '.pu-timeline__playhead', 'width'), decl('timeline', '.pu-timeline__playhead', 'margin-left'), 'inherit'], 'where that of the lanes is');
  // The last number ends clear of the notch over the length: half of its width, and a gap.
  const notch = parseFloat(decl('timeline', '.pu-timeline__length-mark::after', 'width')!) / 2;
  assert.ok(parseFloat(decl('timeline', '.pu-timeline__count[data-last]', 'padding')!.split(' ')[1]!) >= notch + 2);
});

test('a hidden bar is dimmed once, with its lane: its name is 3 : 1 at least on every hue, and well under a shown one’s, in both themes', () => {
  assert.equal(decl('timeline', '.pu-timeline__row[data-dim] .pu-timeline__lane', 'opacity'), 'var(--pu-timeline-hidden)');
  const dims = of('timeline').filter((b) => b.prelude.includes('[data-hidden]') && b.decls.some((d) => d.prop === 'opacity'));
  assert.deepEqual(dims.map((b) => b.prelude), ['.pu-timeline__row:not([data-dim]) .pu-timeline__bar[data-hidden]'], 'and not once more in a lane that is dimmed');
  const wrong: string[] = [];
  for (const theme of THEMES) {
    const map = context(sheets, theme, 'compact');
    const left = Number(resolve(map, 'var(--pu-timeline-hidden)'));
    const panel = colourOf(map, '--pu-ground-panel');
    const dimmed = (on: Rgba): Rgba => over({ ...on, a: on.a * left }, panel);
    for (const kind of ['group', 1, 2, 3, 4, 5, 6, 7]) {
      map.set('--pu-kind', `var(--pu-kind-${kind})`);
      for (const state of ['', ':hover', '[data-chosen]']) {
        const bar = over(parseColour(resolve(map, decl('timeline', `.pu-timeline__bar${state}`, 'background')!)), panel);
        const name = over(colourOf(map, '--pu-ink-1'), bar);
        const [shown, hidden] = [contrast(name, bar), contrast(dimmed(name), dimmed(bar))];
        if (hidden < 3 || hidden > shown * 0.75) wrong.push(`${theme}, ${kind}${state}: ${hidden.toFixed(2)} of ${shown.toFixed(2)}`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});
