// The look of Angle, Pair and ValueRange, read from their stylesheet: measures in each scope, the dial a true circle
// whose needle never eases, targets a finger's size that never overlap, one look for each state, a contrast theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheets, props, selectors } from '../../scripts/styles/css.ts';
import { PRELUDE, blockOf } from '../../scripts/styles/contrast.ts';

const sheets = loadSheets();
const blocks = sheets.find((s) => s.file === 'components/numbers.css')!.blocks;
const FORCED = '@media (forced-colors: active)';
const decl = (selector: string, prop: string, forced = false): string | undefined =>
  blocks.find((b) => b.path.includes(FORCED) === forced && selectors(b.prelude).includes(selector) && b.decls.some((d) => d.prop === prop))?.decls.find((d) => d.prop === prop)?.value;

test('every scope sets the measures of a dial, a pair’s link and a range’s ends; a finger’s targets are 44 px', () => {
  for (const [scope, dial, gap, pair, link, end, hit] of [
    ['compact', '20px', '6px', '4px', '20px', '10px', '20px'],
    ['comfortable', '24px', '6px', '4px', '24px', '10px', '20px'],
    ['touch', '36px', '8px', '8px', '44px', '16px', '44px'],
  ] as const) {
    const map = props(blockOf(sheets, PRELUDE[scope]));
    const got = ['--pu-angle-dial', '--pu-angle-gap', '--pu-pair-gap', '--pu-pair-link', '--pu-range-end', '--pu-range-hit'].map((name) => map.get(name));
    assert.deepEqual(got, [dial, gap, pair, link, end, hit], scope);
  }
  assert.match(decl('.pu-angle__dial::before', 'inset') ?? '', /var\(--pu-target\)/, 'the dial’s target is the scope’s');
  assert.match(decl('.pu-range__box', 'height') ?? '', /var\(--pu-range-hit\)/, 'an end’s target stands inside the control');
});

test('the dial is a true circle, and nothing that follows the hand eases or scales', () => {
  assert.equal(decl('.pu-angle__dial', 'corner-shape'), 'round');
  assert.equal(decl('.pu-range__dot', 'corner-shape'), 'round');
  for (const part of ['.pu-angle__needle', '.pu-range__end', '.pu-range__dot', '.pu-range__span', '.pu-range__bar', '.pu-range__tag']) assert.equal(decl(part, 'transition'), undefined, part);
  assert.ok(!/scale|transform/.test(decl('.pu-angle__dial', 'transition') ?? ''));
  assert.ok(blocks.every((b) => b.decls.every((d) => d.prop !== 'scale' && d.prop !== 'transform')));
});

test('the ends’ targets are parted at one place, so they never overlap, and never reach past their own size', () => {
  const [from, to] = [decl('.pu-range__end[data-end="from"]', 'right') ?? '', decl('.pu-range__end[data-end="to"]', 'left') ?? ''];
  assert.match(from, /\(1 - var\(--pu-range-part\)\) \* 100%/);
  assert.match(to, /var\(--pu-range-part\) \* 100%/);
  for (const edge of [from, to]) assert.match(edge, /^max\(.*min\(/, 'held to half its size either way: with no room it is nothing wide, not a page wide');
});

test('a sideways drag leaves the page its scroll; a turn takes every direction', () => {
  assert.equal(decl('.pu-angle__dial', 'touch-action'), 'none');
  for (const part of ['.pu-range__box', '.pu-range__lane', '.pu-range__span', '.pu-range__end']) assert.equal(decl(part, 'touch-action'), 'pan-y', part);
});

test('a contrast theme: the dial, its needle, the groove, the span and the ends are drawn in the system’s colours', () => {
  assert.match(decl('.pu-angle__dial[role]', 'border', true) ?? '', /ButtonText/);
  assert.equal(decl('.pu-angle .pu-angle__needle', 'background', true), 'CanvasText');
  assert.equal(decl('.pu-range__bar', 'background', true), 'Highlight');
  for (const dot of ['.pu-range .pu-range__dot', '.pu-range[data-paint] .pu-range__dot', '.pu-range[data-keyed="here"] .pu-range__dot']) assert.equal(decl(dot, 'background', true), 'ButtonText', dot);
  assert.match(decl('.pu-range .pu-range__end:focus-visible > .pu-range__dot', 'outline', true) ?? '', /Highlight/);
});

test('a pair with little room keeps its numbers and lets the units go', () => {
  assert.equal(decl('.pu-pair > .pu-value > .pu-value__well', 'flex-wrap'), 'wrap');
  assert.equal(decl('.pu-pair > .pu-value > .pu-value__well', 'overflow'), 'hidden');
  assert.match(decl('.pu-pair .pu-value__input', 'flex') ?? '', /4ch.*100% - var\(--pu-value-prefix\)/, 'never so wide that the number itself would leave its line');
});

test('a contrast theme: a pair’s link that is on is Highlight, under the pointer too', () => {
  for (const s of ['.pu-pair > .pu-pair__link[data-pressed]', '.pu-pair > .pu-pair__link[data-pressed]:hover:not([data-disabled])']) {
    assert.equal(decl(s, 'background', true), 'Highlight', s);
    assert.equal(decl(s, 'color', true), 'HighlightText', s);
  }
});

test('a Dial’s Reset with nothing to go back to looks off by itself; in a dial that is off it is dimmed with the rest, no more', () => {
  const dial = sheets.find((s) => s.file === 'components/dial.css')!.blocks;
  const inks = (forced: boolean): (string | undefined)[] =>
    dial.filter((b) => b.path.includes(FORCED) === forced && b.prelude.includes('.pu-dial__reset:disabled')).flatMap((b) => [b.prelude, b.decls.find((d) => d.prop === 'color')?.value]);
  const off = '.pu-dial:not([data-disabled]) .pu-dial__reset:disabled';
  assert.deepEqual([inks(false), inks(true)], [[off, 'var(--pu-ink-off)'], [off, 'GrayText']]);
});

test('a Dial with no end to its scale: its ticks are counted from the needle', () => {
  const dial = sheets.find((s) => s.file === 'components/dial.css')!.blocks;
  const scale = dial.find((b) => b.prelude === '.pu-dial__ruler:not([data-bounded]) .pu-dial__scale')!.decls;
  const value = (prop: string): string => scale.find((d) => d.prop === prop)?.value ?? '';
  assert.equal(value('left'), 'calc(50% - 2400px)');
  assert.match(value('background-position'), /^calc\(2400px - var\(--pu-dial-x\)\)/);
});

test('a Dial with ends: its faint ticks, and the windows of its paint, stand on the scale’s own, whatever the ruler’s width', () => {
  const dial = sheets.find((sheet) => sheet.file === 'components/dial.css')!.blocks;
  const both = (selector: string, prop: string): string[] =>
    (dial.find((b) => b.prelude === selector && b.decls.some((d) => d.prop === prop))?.decls.find((d) => d.prop === prop)?.value ?? '').replace(/\s+/g, ' ').split(/, ?(?![^(]*\))/);
  // Worked out as the browser does: a percentage is of the room less the tile.
  const work = (calc: string, given: Record<string, number>): number =>
    new Function(`return ${calc.replaceAll('calc(', '(').replaceAll('50%', String(given.half)).replace(/var\(--pu-dial-(\w+)\)/g, (_, name: string) => `(${given[name]})`)};`)() as number;
  const at = { ruler: both('.pu-dial__ruler', 'background-position'), paint: both('.pu-dial__paint', 'mask-position') };
  const tiles = { ruler: both('.pu-dial__ruler', 'background-size'), paint: both('.pu-dial__paint', 'mask-size') };
  // The scale's own, whichever way it is counted: in tiles of the same size.
  assert.deepEqual(both('.pu-dial__scale', 'background-size'), tiles.ruler);
  for (const other of ['.pu-dial__ruler[data-counted] .pu-dial__scale', '.pu-dial__ruler:not([data-bounded]) .pu-dial__scale']) assert.deepEqual(both(other, 'background-size'), [''], other);
  // Two sets of each: the short ticks and the long.
  for (const one of [...Object.values(at), ...Object.values(tiles)]) assert.equal(one.length, 2);
  for (const [step, long] of [[8, 5], [8, 4], [8, 9]] as const)
    for (const room of [280, 303, 391, 420, 1000])
      for (const x of [0, 13.5, 260])
        for (const from of [0, 6, -11]) {
          for (const i of [0, 1] as const) {
            const apart = i ? step * long : step;
            const off = (px: number): number => Math.abs(px - apart * Math.round(px / apart));
            // The scale's zero stands at the ruler's middle less the travel, its ticks counted from --pu-dial-from.
            const tile = work(tiles.ruler[i]!.replace(/ \d+px$/, ''), { step, long, half: 0, x, from });
            const stands = work(at.ruler[i]!.replace(/ 100%$/, ''), { step, long, half: (room - tile) / 2, x, from });
            assert.ok(off(tile) < 1e-6 && off(stands - (room / 2 - x + from)) < 1e-6, `the ruler: ${room} px, ${x} px along, from ${from}, long ${long}`);
            // Along one gradient of hundreds of them Safari leaves strokes out, and makes others twice as wide.
            assert.ok(tile / apart <= 40, `${tile / apart} ticks in a tile`);
            // The paint is as wide as the scale and moves with it: from its own left edge.
            const window = work(tiles.paint[i]!.replace(/ \d+px$/, ''), { step, long, half: 0, x, from });
            const opens = work(at.paint[i]!.replace(/ 100%$/, ''), { step, long, half: 0, x, from });
            assert.ok(off(window) < 1e-6 && off(opens - from) < 1e-6, `the paint: from ${from}, long ${long}`);
          }
        }
});
