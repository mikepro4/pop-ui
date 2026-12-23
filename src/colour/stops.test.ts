// The sums of a sequence of colours: what is in order is handed back as it is; every change keeps the order, the ends and
// two stops at least; the colours between are the time model's own mix; and the text a gradient is written as reads back
// as the same stops.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mixColour } from '../time/colour.ts';
import { parseColour, toOklab } from './colour.ts';
import { addStop, evenStops, fewerStops, FINELY, moveStop, nearestStop, orderStops, paintedStops, plainStops, putStop, recolourStop, removeStop, resolveStops, reverseStops, sameStops, sampleStops, shownAt, stopReach, stopsFrom, stopsToCSS, widestPlace, type ColourStop } from './stops.ts';

const THREE: readonly ColourStop[] = [[0, '#101418'], [0.5, '#d2467a', 'rose'], [1, '#f0c04a']];
const bytes = (hex: string): number[] => {
  const { r, g, b, a } = parseColour(hex)!;
  return [r, g, b, a * 255];
};
const apart = (a: string, b: string): number => Math.max(...bytes(a).map((n, i) => Math.abs(n - bytes(b)[i]!)));
const furthest = (a: readonly string[], b: readonly string[]): number => Math.max(...a.map((hex, i) => apart(hex, b[i]!)));

test('a sequence in order is handed back untouched, whatever its colours are written as', () => {
  for (const list of [THREE, [[0, 'nonsense'], [0.001, 'hsl(0 100% 50%)'], [1, '#ABC']] as ColourStop[], [[0, '#000000'], [0.3333333, '#111111'], [1, '#222222']] as ColourStop[]]) assert.ok(orderStops(list) === list);
  // A thousandth apart in binary fractions is a thousandth.
  const near = [[0, '#000000'], ...Array.from({ length: 998 }, (_, i) => [(i + 1) / 1000, '#808080'] as const), [1, '#ffffff']] as ColourStop[];
  assert.ok(orderStops(near) === near);
});

test('any other list is ordered, stretched to the whole way, and no two are left in one place', () => {
  assert.deepEqual(orderStops([[0.75, '#0000ff'], [0.25, '#ff0000', 'red'], [0.5, '#00ff00']]), [[0, '#ff0000', 'red'], [0.5, '#00ff00'], [1, '#0000ff']]);
  assert.deepEqual(orderStops([[0, '#a00000'], [50, '#00a000'], [100, '#0000a0']]).map(([at]) => at), [0, 0.5, 1]);
  // Two in one place are a hard edge, in the order they were given.
  assert.deepEqual(orderStops([[0, '#a00000'], [0.5, '#00a000'], [0.5, '#0000a0'], [1, '#ffffff']]), [[0, '#a00000'], [0.5, '#00a000'], [0.501, '#0000a0'], [1, '#ffffff']]);
  assert.deepEqual(orderStops([[0, '#a00000'], [0, '#00a000'], [1, '#0000a0'], [1, '#ffffff']]).map(([at]) => at), [0, 0.001, 0.999, 1]);
  // Out of order alone: a place off the grain is kept to its last figure.
  assert.deepEqual(orderStops([[1, '#ffffff'], [0.123456789, '#808080'], [0, '#000000']]).map(([at]) => at), [0, 0.123456789, 1]);
  assert.deepEqual(orderStops([[0, '#a00000'], [Number.NaN, '#00a000'], [1, '#0000a0']]).map(([at]) => at), [0, 0.001, 1]);
  assert.deepEqual(orderStops([[0.4, '#a00000'], [0.4, '#00a000']]), [[0, '#a00000'], [1, '#00a000']]);
  for (const list of [[], [[0.3, '#a00000', 'red']], [[5, '#a00000'], [-5, '#00a000'], [5, '#0000a0']], Array.from({ length: 3000 }, () => [0.5, '#808080'])] as unknown as ColourStop[][]) {
    const once = orderStops(list);
    assert.deepEqual([once[0]![0], once[once.length - 1]![0], once.length], [0, 1, Math.max(2, list.length)]);
    if (list.length < 1000) assert.ok(orderStops(once) === once, 'and stays as it is');
  }
  assert.deepEqual(orderStops([[0.3, '#a00000', 'red']]), [[0, '#a00000', 'red'], [1, '#a00000', 'red']]);
  assert.deepEqual(orderStops([]).map(([, hex]) => hex), ['#00000000', '#00000000'], 'none is nothing');
});

test('33 colours of red to blue are the time model’s mix at their places, and no two neighbours jump in lightness', () => {
  const read = sampleStops([[0, '#ff0000'], [1, '#0000ff']], 33);
  assert.deepEqual(read, Array.from({ length: 33 }, (_, i) => mixColour('#ff0000', '#0000ff', i / 32)));
  // Every pair of the cube's sixteen steps a side taken five at a time: within 3% of lightness, but for those that go near
  // black, where one level of 8 bits is 6.7% by itself (and black to white is 1 in 32 a step). Over every pair of all sixteen
  // it is 2.9%, and near black 8.5%.
  const levels = [0, 85, 170, 255];
  const cube = levels.flatMap((r) => levels.flatMap((g) => levels.map((b) => `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`)));
  for (const from of cube)
    for (const to of cube) {
      const light = sampleStops([[0, from], [1, to]], 33).map((hex) => toOklab(parseColour(hex)!)[0]);
      const step = Math.max(...light.slice(1).map((l, i) => Math.abs(l - light[i]!)));
      assert.ok(step < (Math.min(...light) < 0.15 ? 0.068 : 0.03), `${from} to ${to}: ${step}`);
    }
});

test('what cannot be read is passed over: its neighbours mix across it, and nothing readable is nothing', () => {
  assert.deepEqual(sampleStops([[0, '#ff0000'], [0.5, 'no colour'], [1, '#0000ff']], 5), sampleStops([[0, '#ff0000'], [1, '#0000ff']], 5));
  assert.deepEqual(sampleStops([[0, 'no colour'], [0.5, '#00ff00'], [1, '#0000ff']], 3), ['#00ff00', '#00ff00', '#0000ff']);
  assert.deepEqual(sampleStops([[0, 'x'], [1, 'y']], 2), ['#00000000', '#00000000']);
  assert.deepEqual([sampleStops(THREE, 1), sampleStops(THREE, 0)], [['#101418'], []]);
});

test('opacity is mixed too', () => {
  assert.deepEqual(sampleStops([[0, '#ff0000'], [1, '#ff000000']], 3), ['#ff0000', '#ff000080', '#ff000000']);
});

test('a bar is painted with 33 colours, every stop at its own place, and more where stops stand near', () => {
  assert.equal(paintedStops(THREE).length, 33);
  const edge: ColourStop[] = [[0, '#ff0000'], [0.41, '#ffff00'], [0.411, '#0000ff'], [1, '#000000']];
  const painted = paintedStops(edge);
  for (const [at, hex] of edge) assert.ok(painted.some(([p, c]) => p === at && c === hex), `${hex} at ${at}`);
  const forty = Array.from({ length: 40 }, (_, i) => [i / 39, i % 2 ? '#ff0000' : '#0000ff'] as const);
  const many = paintedStops(forty);
  for (const [at, hex] of forty) assert.ok(many.some(([p, c]) => p === at && c === hex));
  assert.ok(many.some(([p]) => Math.abs(p - 0.5 / 39) < 1e-9), 'the middle of a stretch shorter than the grid');
  assert.deepEqual(painted.map(([p]) => p), painted.map(([p]) => p).sort((a, b) => a - b));
});

/** A renderer that mixes the levels as they are written, each colour weighed by its opacity: what a browser does with plain stops. */
const plainly = (points: readonly (readonly [number, string])[], at: number): number[] => {
  const next = Math.max(1, points.findIndex(([p]) => p >= at));
  const [[from, a], [to, b]] = [points[next - 1]!, points[next]!];
  const along = to === from ? 1 : (at - from) / (to - from);
  const weigh = (hex: string): number[] => bytes(hex).map((n, i, all) => (i < 3 ? (n * all[3]!) / 255 : n));
  return weigh(a).map((n, i) => n + (weigh(b)[i]! - n) * along);
};
const written = (levels: number[]): string => `#${levels.map((n, i) => Math.round(i < 3 && levels[3]! > 0 ? (n * 255) / levels[3]! : n).toString(16).padStart(2, '0')).join('')}`;
const browser = (stops: readonly ColourStop[], count: number): string[] => Array.from({ length: count }, (_, i) => written(plainly(stops as never, i / (count - 1))));

test('a renderer that reads a sequence its own way is asked once, and every stop’s own place is among what is painted', () => {
  const asked: number[] = [];
  const sample = (stops: readonly ColourStop[], count: number): string[] => {
    asked.push(count);
    return browser(stops, count);
  };
  // Its colours evenly are enough where each stop is at the place of one; else as many are asked for as find every place.
  for (const [list, count, painted] of [
    [[[0, '#000000'], [0.25, '#ffffff'], [1, '#000000']], 33, 33],
    [[[0, '#000000'], [0.1406, '#ffffff'], [1, '#000000']], 1001, 34],
    [[[0, '#000000'], [0.5, '#ffffff'], [0.507, '#ff0000'], [1, '#000000']], 1001, 258],
  ] as [ColourStop[], number, number][]) {
    asked.length = 0;
    const points = paintedStops(list, sample);
    assert.deepEqual([asked, points.length], [[count], painted]);
    assert.deepEqual(points.map(([p]) => p), points.map(([p]) => p).sort((a, b) => a - b));
    for (const [at, hex] of list) assert.ok(points.some(([p, c]) => p === at && apart(c, hex) <= 1), `${hex} at ${at}`);
  }
  assert.equal(FINELY, 1001);
  assert.deepEqual(paintedStops(THREE, () => []).map(([, hex]) => hex), Array(3).fill('#00000000'), 'one that gives nothing shows nothing');
});

test('as CSS: 33 colours, with their places only where they are not even', () => {
  assert.equal(stopsToCSS([[0, '#ff0000'], [1, '#0000ff']]), `linear-gradient(to right, ${sampleStops([[0, '#ff0000'], [1, '#0000ff']], 33).join(', ')})`);
  assert.match(stopsToCSS([[0, '#ff0000'], [0.41, '#00ff00'], [1, '#0000ff']]), /#00ff00 41%/);
});

/** The stops of a CSS text of this module's, and how far a browser's gradient of them is from what was painted. */
const readCSS = (css: string): [number, string][] => [...css.matchAll(/(#[0-9a-f]+) ([\d.]+)%/g)].map((m) => [Number(m[2]) / 100, m[1]!]);
const missed = (css: string, painted: readonly (readonly [number, string])[]): number => {
  const told = readCSS(css);
  return Math.max(...Array.from({ length: 1000 }, (_, i) => Math.max(...plainly(told, i / 999).map((n, k) => Math.abs(n - plainly(painted, i / 999)[k]!)))));
};

test('as CSS with `sample`: what that renderer shows, by as few plain stops as stay within two levels, 64 at most', () => {
  // One that mixes as a browser does needs no more than the stops themselves.
  assert.equal(stopsToCSS(THREE, browser), 'linear-gradient(to right, #101418ff 0%, #d2467aff 50%, #f0c04aff 100%)');
  // One that eases between them, over an opacity too.
  const eased = (stops: readonly ColourStop[], count: number): string[] =>
    Array.from({ length: count }, (_, i) => {
      const at = i / (count - 1);
      const next = Math.max(1, stops.findIndex(([p]) => p >= at));
      const [[from, a], [to, b]] = [stops[next - 1]!, stops[next]!];
      const along = (at - from) / (to - from);
      return mixColour(a, b, along * along * (3 - 2 * along));
    });
  for (const list of [THREE, [[0, '#ff0000'], [0.37, '#00ff0000'], [0.9, '#0000ff'], [1, '#ffffff80']], [[0, '#000000'], [0.41, '#ffffff'], [0.415, '#ff0000'], [1, '#0000ff']]] as ColourStop[][]) {
    const css = stopsToCSS(list, eased);
    assert.ok(readCSS(css).length <= 64 && missed(css, paintedStops(list, eased)) <= 2.05, `${readCSS(css).length} stops, ${missed(css, paintedStops(list, eased))} levels`);
    assert.ok(missed(stopsToCSS(list).replace(/(#\w+)(?=[,)])/g, '$1 0%'), paintedStops(list, eased)) > 20, 'the mix in OKLab is another picture');
  }
  const noise = (_: unknown, count: number): string[] => Array.from({ length: count }, (_, i) => ((i * 7919) % 1009 < 505 ? '#000000' : '#ffffff'));
  assert.equal(readCSS(stopsToCSS([[0, '#000000'], [0.501, '#ffffff'], [0.51, '#000000'], [1, '#ffffff']], noise)).length, 64);
});

test('a stop added is of the colour shown there, so nothing it shows changes', () => {
  const list: ColourStop[] = [[0, '#ff0000'], [0.3, '#00ff80cc', 'mint'], [0.62, 'no colour'], [1, '#0000ff']];
  for (const at of [0, 0.1, 0.2999, 0.3, 0.5, 0.62, 0.8, 1]) {
    const made = addStop(list, at, 128)!;
    assert.equal(made.stops.length, 5);
    assert.ok(Math.abs(made.stops[made.index]![0] - at) <= 0.002, `${at}`);
    assert.ok(orderStops(made.stops) === made.stops);
    assert.ok(furthest(sampleStops(made.stops, 33), sampleStops(list, 33)) <= 1, `${at}`);
  }
  assert.deepEqual(addStop(THREE, 0.25, 4)!.index, 1);
  assert.equal(addStop(THREE, 0.25, 3), null, 'full');
  assert.equal(addStop(THREE, Number.NaN, 4)!.index, 1);
});

test('where there is no room a stop is put just beside, and nowhere when there is none near', () => {
  const edge: ColourStop[] = [[0, '#ff0000'], [0.5, '#ffff00'], [0.501, '#0000ff'], [1, '#000000']];
  const beside = addStop(edge, 0.5004, 128)!;
  assert.deepEqual([beside.index, beside.stops[1]![0]], [1, 0.499]);
  const packed = orderStops(Array.from({ length: 60 }, (_, i) => [i === 0 ? 0 : i === 59 ? 1 : 0.4 + i / 1000, '#808080'] as const));
  assert.equal(addStop(packed, 0.43, 128), null);
  assert.equal(putStop(THREE, 0.7, 9, (at) => (at === 0.7 ? '#123456' : 'x'))!.stops[2]![1], '#123456');
});

test('a stop is moved between its neighbours and never past them; the ends stay; what it follows goes with it', () => {
  assert.deepEqual(moveStop(THREE, 1, 0.3), [THREE[0], [0.3, '#d2467a', 'rose'], THREE[2]]);
  assert.deepEqual([moveStop(THREE, 1, -4)[1]![0], moveStop(THREE, 1, 4)[1]![0]], [0.001, 0.999]);
  for (const [index, to] of [[0, 0.4], [2, 0.4], [9, 0.4], [1, 0.5], [1, 0.5004], [1, Number.NaN]] as const) assert.ok(moveStop(THREE, index, to) === THREE, `${index} to ${to}`);
  // A neighbour off the grain: held inside it, never rounded past.
  const off: ColourStop[] = [[0, '#000000'], [0.3333333, '#111111'], [0.5, '#222222'], [0.6666666, '#333333'], [1, '#444444']];
  assert.deepEqual([moveStop(off, 2, 0)[2]![0], moveStop(off, 2, 1)[2]![0]], [0.335, 0.665]);
  assert.deepEqual(stopReach(off, 2), [0.335, 0.665]);
  assert.deepEqual([stopReach(off, 0), stopReach(off, 4)], [[0, 0], [1, 1]]);
  const tight: ColourStop[] = [[0, '#000000'], [0.5, '#111111'], [0.501, '#222222'], [0.502, '#333333'], [1, '#444444']];
  assert.deepEqual(stopReach(tight, 2), [0.501, 0.501]);
  assert.ok(moveStop(tight, 2, 0.9) === tight);
});

test('a stop is recoloured alone, linked or not; in a loop both ends are one', () => {
  assert.deepEqual(recolourStop(THREE, 1, '#00ff00')[1], [0.5, '#00ff00']);
  assert.deepEqual(recolourStop(THREE, 0, '#00ff00', 'green'), [[0, '#00ff00', 'green'], THREE[1], THREE[2]]);
  assert.ok(recolourStop(THREE, 1, '#d2467a', 'rose') === THREE, 'the same is nothing');
  assert.notEqual(recolourStop(THREE, 1, '#d2467a'), THREE, 'the same colour no longer following is a change');
  assert.deepEqual(recolourStop(THREE, 2, '#00ff00', 'green', true), [[0, '#00ff00', 'green'], THREE[1], [1, '#00ff00', 'green']]);
  assert.deepEqual(recolourStop(THREE, 1, '#00ff00', undefined, true), [THREE[0], [0.5, '#00ff00'], THREE[2]]);
});

test('a stop is taken away while more than two stand; without an end the rest is stretched, and a loop closes again', () => {
  const four: ColourStop[] = [[0, '#ff0000'], [0.2, '#00ff00', 'green'], [0.6, '#0000ff'], [1, '#ff0000']];
  assert.deepEqual(removeStop(four, 1), [four[0], four[2], four[3]]);
  assert.deepEqual(removeStop(four, 0), [[0, '#00ff00', 'green'], [0.5, '#0000ff'], [1, '#ff0000']]);
  assert.deepEqual(removeStop(four, 0, true), [[0, '#00ff00', 'green'], [0.5, '#0000ff'], [1, '#00ff00', 'green']]);
  assert.deepEqual(removeStop(four, 3, true), [[0, '#0000ff'], [0.333333, '#00ff00', 'green'], [1, '#0000ff']]);
  assert.deepEqual(removeStop(four, 1, true), [four[0], four[2], four[3]]);
  const two = four.slice(0, 1).concat(four.slice(3)) as readonly ColourStop[];
  assert.ok(removeStop(two, 0) === two && removeStop(four, 9) === four);
});

test('spread evenly, and read from the other end', () => {
  assert.deepEqual(evenStops([[0, '#a00000'], [0.1, '#00a000'], [0.2, '#0000a0'], [1, '#ffffff']]).map(([at]) => at), [0, 0.333, 0.667, 1]);
  assert.ok(evenStops(THREE) === THREE);
  const list: ColourStop[] = [[0, '#a00000'], [0.1, '#00a000', 'green'], [1, '#ffffff']];
  assert.deepEqual(reverseStops(list), [[0, '#ffffff'], [0.9, '#00a000', 'green'], [1, '#a00000']]);
  assert.deepEqual(reverseStops(reverseStops(list)), list);
  const fine: ColourStop[] = [[0, '#a00000'], [0.125, '#00a000'], [0.3337, '#0000a0'], [1, '#ffffff']];
  assert.deepEqual(reverseStops(fine).map(([at]) => at), [0, 0.6663, 0.875, 1], 'to the last figure');
  assert.deepEqual(reverseStops(reverseStops(fine)), fine);
  assert.equal(widestPlace(list), 0.55);
  assert.equal(widestPlace(evenStops([[0, '#a'], [0.4, '#b'], [1, '#c']])), 0.25);
});

test('fewer: the ends and the stops that tell its shape best are kept, as they were given', () => {
  // A straight run with one sharp turn in it.
  const run: ColourStop[] = Array.from({ length: 11 }, (_, i) => [i / 10, i === 7 ? '#ff0000' : mixColour('#000000', '#ffffff', i / 10), `n${i}`]);
  const kept = fewerStops(run, 5);
  assert.equal(kept.length, 5);
  for (const i of [0, 6, 7, 8, 10]) assert.ok(kept.includes(run[i]!), `${i}`);
  assert.ok(fewerStops(run, 11) === run && fewerStops(run, 50) === run);
  assert.deepEqual(fewerStops(run, 1).map((s) => s[2]), ['n0', 'n10']);
  // One colour throughout, and only its opacity turns: twice, neither in the middle of what is left.
  const veil: ColourStop[] = Array.from({ length: 11 }, (_, i) => [i / 10, i === 2 || i === 7 ? '#3366cc00' : '#3366cc']);
  assert.deepEqual([5, 8].map((most) => [veil[2]!, veil[7]!].filter((stop) => fewerStops(veil, most).includes(stop)).length), [2, 2]);
  const odd = run.map((stop, i): ColourStop => (i === 5 ? [0.5, 'no colour'] : stop));
  assert.ok(!fewerStops(odd, 10).includes(odd[5]!), 'one that shows nothing goes first');
});

test('stops drawn with their named colours of the moment', () => {
  const palette = [{ id: 'rose', name: 'Rose', value: '#00ff00' }];
  assert.deepEqual(resolveStops(THREE, palette)[1], [0.5, '#00ff00', 'rose']);
  assert.ok(resolveStops(THREE, []) === THREE);
  assert.ok(resolveStops(THREE, [{ id: 'rose', value: '#d2467a' }]) === THREE);
  assert.equal(shownAt(resolveStops(THREE, palette), 0.5), '#00ff00');
});

test('changed elsewhere, each stop is still the one it was: by its colour or its name, else by its place', () => {
  const [A, B, C, D] = ['#101418', '#d2467a', '#3cb4c8', '#f0c04a'] as const;
  const list = (...stops: ColourStop[]): readonly ColourStop[] => stops;
  const was = list([0, A], [0.3, B, 'rose'], [0.6, C], [1, D]);
  // Every change of this file, made elsewhere, and its undoing.
  assert.deepEqual(sameStops(was, addStop(was, 0.15, 9)!.stops), [0, -1, 1, 2, 3], 'one more before it');
  assert.deepEqual(sameStops(addStop(was, 0.15, 9)!.stops, was), [0, 2, 3, 4]);
  assert.deepEqual(sameStops(was, removeStop(was, 1)), [0, 2, 3], 'taken away, no other is it');
  assert.deepEqual(sameStops(was, removeStop(was, 0)), [1, 2, 3], 'without an end the rest is stretched: they have moved, and are not the end');
  assert.deepEqual(sameStops(removeStop(was, 0), was), [-1, 0, 1, 2]);
  assert.deepEqual(sameStops(was, moveStop(was, 1, 0.55)), [0, 1, 2, 3]);
  assert.deepEqual(sameStops(was, recolourStop(was, 1, '#808080')), [0, 1, 2, 3]);
  assert.deepEqual(sameStops(was, recolourStop(was, 1, '#00a1ff', 'rose')), [0, 1, 2, 3], 'the named colour it follows has changed');
  assert.deepEqual(sameStops(was, evenStops(was)), [0, 1, 2, 3]);
  assert.deepEqual(sameStops(was, reverseStops(was)), [3, 2, 1, 0]);
  // Of one colour each: only their order tells them apart, and those that stand still are not the one that is gone.
  const plain = list([0, A], [0.1, B], [0.2, B], [0.7, B], [1, A]);
  assert.deepEqual(sameStops(plain, evenStops(plain)), [0, 1, 2, 3, 4]);
  assert.deepEqual(sameStops(plain, removeStop(plain, 2)), [0, 1, 3, 4]);
  assert.deepEqual(sameStops(plain, reverseStops(plain)), [4, 3, 2, 1, 0]);
  // Two changes in one.
  assert.deepEqual(sameStops(was, list([0, A], [0.1, '#123456'], [0.45, B], [0.6, C], [1, '#ffffff'])), [0, -1, 1, 2, 3]);
  assert.deepEqual(sameStops(was, list([0, A], [0.4, '#123456'], [0.6, C], [1, D])), [0, 1, 2, 3], 'moved and recoloured at once, in a list as long');
  assert.deepEqual(sameStops(was, list([0, A], [0.6, C], [0.8, '#123456'], [1, D])), [0, 2, -1, 3], 'one gone and another added elsewhere');
  // As a store writes them: capitals, and places to three figures.
  assert.deepEqual(sameStops(list([0, A], [0.33333, B], [1, D]), list([0, '#101418FF'], [0.333, '#D2467A'], [1, 'rgb(240 192 74)'])), [0, 1, 2]);
  assert.deepEqual([sameStops([], was), sameStops(was, [])], [[-1, -1, -1, -1], []]);
  const many = Array.from({ length: 128 }, (_, i): ColourStop => [i / 127, i % 3 ? '#808080' : '#a0a0a0']);
  const began = performance.now();
  assert.deepEqual(sameStops(many, removeStop(many, 64)), [...many.keys()].filter((i) => i !== 64));
  assert.ok(performance.now() - began < 100);
});

test('nearest to a place; of two as near the later, which takes the place of one taken away', () => {
  const list: readonly ColourStop[] = [[0, '#000000'], [0.5, '#808080'], [1, '#ffffff']];
  assert.deepEqual([0, 0.2, 0.25, 0.3, 0.75, 0.9, 1].map((at) => nearestStop(list, at)), [0, 0, 1, 1, 2, 2, 2]);
});

test('text read as stops: a CSS gradient with or without places, or a list of codes', () => {
  assert.deepEqual(stopsFrom('background: linear-gradient(90deg, #f00, rgb(0 255 0) 30%, #0000ff80);'), [[0, '#ff0000'], [0.3, '#00ff00'], [1, '#0000ff80']]);
  assert.deepEqual(stopsFrom('radial-gradient(circle at 50% 50%, hsl(0, 100%, 50%), #00f, #fff)'), [[0, '#ff0000'], [0.5, '#0000ff'], [1, '#ffffff']]);
  assert.deepEqual(stopsFrom('linear-gradient(in oklab to right, #f00 0 50%, 60%, #00f 50%)'), [[0, '#ff0000'], [0.5, '#ff0000'], [0.501, '#0000ff'], [1, '#0000ff']]);
  assert.deepEqual(stopsFrom('conic-gradient(from 90deg, #f00 0deg, #0f0 90deg, #00f 1turn)'), [[0, '#ff0000'], [0.25, '#00ff00'], [1, '#0000ff']]);
  // What stands inside the ends stays where it stands; what stands outside is cut.
  assert.deepEqual(stopsFrom('linear-gradient(#f00 25%, #00f 75%)'), [[0, '#ff0000'], [0.25, '#ff0000'], [0.75, '#0000ff'], [1, '#0000ff']]);
  assert.deepEqual(stopsFrom('linear-gradient(#000000 -100%, #ffffff 100%)'), [[0, mixColour('#000000', '#ffffff', 0.5)], [1, '#ffffff']]);
  for (const list of ['#ff0000 #00ff00\n#0000ff', '["#ff0000", "#00ff00", "#0000ff"]', '#ff0000; rgb(0, 255, 0); #0000ff', 'Rust: #F00, moss: #0F0, and #00F (brand 123456)', 'ff0000 00ff00 0000ff', 'FF0000-00ff00-0000ff', '["ff0000","00ff00","0000ff"]', 'f00, 0f0, 00f'])
    assert.deepEqual(stopsFrom(list), [[0, '#ff0000'], [0.5, '#00ff00'], [1, '#0000ff']], list);
  for (const no of ['', 'add a bed, facade', '#ff0000', 'linear-gradient(#f00', 'linear-gradient(90deg)', `#f00 #0f0 ${' '.repeat(50_000)}`]) assert.equal(stopsFrom(no), null, no.slice(0, 40));
  assert.equal(stopsFrom(7 as unknown as string), null);
});

test('words without a # are colours only when the text is nothing else: ids, numbers and prose change nothing', () => {
  for (const no of ['3f2a9c1d 8b04e7f2', '9b8a9b6 282e792', '555012 555019', '123 456', '5550123 5550199', 'fixed in 3f2a9c and 8b04e7', '264653 2a9d8', '264653 fff', '264653, 2a9d8f and e9c46a', 'ff0000', 'ff0000ff 00ff00ff', '12:30 14:45', '2026-12-22', 'https://example.com/264653-2a9d8f'])
    assert.equal(stopsFrom(no), null, no);
});

test('a gradient is read whole or not at all: CSS’s names and `transparent` too, a variable or a length not', () => {
  assert.deepEqual(stopsFrom('linear-gradient(90deg, red, RebeccaPurple 20%, white)'), [[0, '#ff0000'], [0.2, '#663399'], [1, '#ffffff']]);
  // Gone, a colour is still its neighbour's: no grey is mixed in on the way.
  assert.deepEqual(stopsFrom('linear-gradient(to top, #fff, transparent)'), [[0, '#ffffff'], [1, '#ffffff00']]);
  assert.deepEqual(stopsFrom('linear-gradient(red, transparent 40%, blue)'), [[0, '#ff0000'], [0.4, '#ff000000'], [0.401, '#0000ff00'], [1, '#0000ff']]);
  assert.deepEqual(stopsFrom('linear-gradient(transparent, transparent 10%, red, transparent, transparent)'), [[0, '#ff000000'], [0.1, '#ff000000'], [0.4, '#ff0000'], [0.7, '#ff000000'], [1, '#ff000000']]);
  for (const no of ['linear-gradient(90deg, #f00, var(--brand), #00f)', 'linear-gradient(var(--a), #0f0, #00f)', 'linear-gradient(#f00, currentcolor, #00f)', 'linear-gradient(#f00, color(display-p3 1 0 0), #00f)', 'linear-gradient(#f00 foo, #00f)', 'linear-gradient(#f00 12, #00f)', 'linear-gradient(brand 0%, #f00 50%, #00f)'])
    assert.equal(stopsFrom(no), null, no);
});

test('a gradient as tools write it: a radial’s size and place, a prefix, comments, lengths', () => {
  const grey: ColourStop[] = [[0, '#d9d9d9'], [1, '#737373']];
  for (const css of [
    'background: radial-gradient(50% 50% at 50% 50%, #D9D9D9 0%, #737373 100%);',
    'radial-gradient(120px at center, #D9D9D9, #737373)',
    'radial-gradient(120px 80px, #D9D9D9, #737373)',
    'radial-gradient(120px var(--tall) at 0 0, #D9D9D9, #737373)',
    'radial-gradient(120px circle at center, #D9D9D9, #737373)',
    'radial-gradient(calc(50% - 1em) at 0 0, #D9D9D9, #737373)',
    'radial-gradient(farthest-corner at top left in oklch longer hue, #D9D9D9, #737373)',
    '-webkit-linear-gradient(left, #D9D9D9 0%, #737373 100%)',
    '-webkit-radial-gradient(center, ellipse cover, #D9D9D9 0%, #737373 100%)',
    'repeating-linear-gradient(-45deg, #D9D9D9, #737373)',
    '/* a, b */ linear-gradient(/* to left */ to right, #D9D9D9 /* light, #fff */ 0%, #737373 100%) /* and on',
    'linear-gradient(to right, #D9D9D9 0px, #737373 240px)',
    'linear-gradient(to right, #D9D9D9, #737373 12.5rem)',
    'linear-gradient(#D9D9D9 calc(0px + 1em), #737373 var(--end))',
  ])
    assert.deepEqual(stopsFrom(css), grey, css);
  // Every place a length: shares of the furthest. One among shares is as if it had none.
  assert.deepEqual(stopsFrom('linear-gradient(90deg, #f00 0, #0f0 60px, #00f 240px)'), [[0, '#ff0000'], [0.25, '#00ff00'], [1, '#0000ff']]);
  assert.deepEqual(stopsFrom('linear-gradient(90deg, #f00 24px, #0f0, #00f 240px)'), [[0, '#ff0000'], [0.1, '#ff0000'], [0.55, '#00ff00'], [1, '#0000ff']]);
  assert.deepEqual(stopsFrom('linear-gradient(90deg, #f00 0%, #0f0 60px, #00f 100%)'), [[0, '#ff0000'], [0.5, '#00ff00'], [1, '#0000ff']]);
  assert.deepEqual(stopsFrom('linear-gradient(90deg, #f00 10px, #0f0 4em, #00f)'), [[0, '#ff0000'], [0.5, '#00ff00'], [1, '#0000ff']]);
  assert.deepEqual(stopsFrom('linear-gradient(90deg, #f00 60px, #00f)'), [[0, '#ff0000'], [1, '#0000ff']], 'how long the whole is, is not told');
  // Places that go back stand where the one before them does.
  assert.deepEqual(stopsFrom('linear-gradient(90deg, #f00 0%, #0f0 60%, #00f 30%, #fff 100%)'), [[0, '#ff0000'], [0.6, '#00ff00'], [0.601, '#0000ff'], [1, '#ffffff']]);
});

test('an SVG’s gradient is read as it stands there, its places and opacities with it, or not at all', () => {
  const stops: ColourStop[] = [[0, '#d9d9d9'], [0.2, '#ff0000'], [1, '#73737300']];
  for (const svg of [
    '<svg width="9"><path fill="url(#a)"/><defs><linearGradient id="a" x1="0" x2="9" gradientUnits="userSpaceOnUse">\n<stop stop-color="#D9D9D9"/>\n<stop offset="0.2" stop-color="#FF0000"/>\n<stop offset="1" stop-color="#737373" stop-opacity="0"/>\n</linearGradient></defs></svg>',
    `<stop offset="0%" style="stop-color:rgb(217,217,217);stop-opacity:1" /><stop offset='20%' stop-color='blue' style='stop-opacity: 100%; stop-color: red'></stop><stop offset="100%" style="stop-color:#737373;stop-opacity:0"/>`,
    '<stop stopColor="#d9d9d9" /><stop offset={0.2} stopColor="red" stopOpacity={1} /><stop offset="1" stopColor="#737373" stopOpacity="0" />',
    '<radialGradient><stop stop-color="#d9d9d9"/><!-- <stop offset=".1" stop-color="lime"/> --><stop offset=".2" stop-color="red"/><stop offset="1" stop-color="#73737300"/></radialGradient><linearGradient><stop stop-color="lime"/><stop offset="1" stop-color="navy"/></linearGradient>',
    '<svg:stop stop-color="#d9d9d9"/><svg:stop offset="20%" stop-color="red"/><svg:stop offset="1" stop-color="#737373" stop-opacity="0"/>',
  ])
    assert.deepEqual(stopsFrom(svg), stops, svg);
  // Kept between 0 and 1, and none before the one written before it; an opacity is of the colour's own.
  assert.deepEqual(stopsFrom('<stop offset="-20%" stop-color="#f00"/><stop offset="0.6" stop-color="#0f0"/><stop offset="0.3" stop-color="#00f"/><stop offset="140%" stop-color="#ffffff80" stop-opacity="50%"/>'), [[0, '#ff0000'], [0.6, '#00ff00'], [0.601, '#0000ff'], [1, '#ffffff40']]);
  assert.deepEqual(stopsFrom('<stop offset="0.1" stop-color="red"/><stop offset="0.7" stop-color="transparent"/>'), [[0, '#ff0000'], [0.1, '#ff0000'], [0.7, '#ff000000'], [1, '#ff000000']]);
  // By SVG's own rules: a stop that names no colour is black, and an opacity left empty is none; a word of JSX's in its braces.
  const greys: ColourStop[] = [[0, '#000000'], [1, '#ffffff']];
  for (const svg of ['<linearGradient id="a"><stop/><stop offset="1" stop-color="white"/></linearGradient>', '<stop stop-opacity=""/><stop offset="1" stop-color="#fff" stop-opacity=""/>', `<stop offset={'0%'} stopColor={'#000'} /><stop offset={"1"} stopColor={\`#fff\`} stopOpacity={'1'} />`, `<stop style={{stopColor:"rgb(0, 0, 0)",stopOpacity:1}}/><stop offset={1} style={{ stopOpacity: '1', stopColor: '#fff' }}/>`])
    assert.deepEqual(stopsFrom(svg), greys, svg);
  for (const half of ['stop-opacity=".5"', 'style="stop-opacity:50%"', "style={{ stopOpacity: '.5' }}", 'stopOpacity={0.5}'])
    assert.deepEqual(stopsFrom(`<stop ${half}/><stop offset="1" stop-opacity="0"/>`), [[0, '#00000080'], [1, '#00000000']], half);
  // One that is not told whole, among others that are; and one alone, though codes stand beside it. What names no colour is not
  // told where its colour may stand in a class, a sheet or what is spread into it.
  const more = '<stop offset="0.4" stop-color="#0f0"/><stop offset="1" stop-color="#fff"/>';
  for (const no of [`<stop class="a"/>${more}`, `<stop className={a} />${more}`, `<stop {...one} />${more}`, `<style>#a { stop-color: red }</style><stop id="a"/>${more}`, `<stop stop-color="var(--a, #f00)"/>${more}`, `<stop style={{ stopColor: brand }}/>${more}`, `<stop style={one}/>${more}`, `<stop offset="{at}" stop-color="#f00"/>${more}`, `<stop offset=0.2 stop-color=#f00>${more}`, `<stop stop-color="#f00" stop-opacity="var(--o)"/>${more}`, '<stop stop-color="#f00"/><path fill="#0f0"/><path fill="#00f"/>'])
    assert.equal(stopsFrom(no), null, no);
  assert.deepEqual(stopsFrom(`<stop-sign></stop-sign>${more}`), [[0, '#00ff00'], [0.4, '#00ff00'], [1, '#ffffff']], 'another element is no stop');
  // Nor where it is said in a framework's own way, or in what may be anything's: it is never black instead.
  for (const no of [':stop-color="brand"', '[attr.stop-color]="from"', 'style={{ stopColor }}', 'style:stop-color={from}', 'class:warm={on}', '[class.warm]="on"', 'id="a"', 'v-bind="one"', '[ngStyle]="one"', 'style=${one}', 'data-gap="a>b" stop-color="#f00"'])
    assert.equal(stopsFrom(`<stop ${no}/>${more}`), null, no);
  assert.equal(stopsFrom(`<style>stop { stop-color: red }</style><stop/>${more}`), null, 'a sheet may know it by its kind');
  // The same of its place and its opacity: named and not read, they are not 0 and whole.
  for (const no of [':offset="at"', '[attr.offset]="at"', '{offset}', ':stop-opacity="seen"', 'style={{ stopOpacity }}'])
    assert.equal(stopsFrom(`<stop stop-color="#f00" ${no}/>${more}`), null, no);
  // A text cut in its last tag has not told that one.
  for (const cut of ['', ' ', ' st', ' stop-opacity="0"', ' stop-color', ' stop-color="#f'])
    assert.equal(stopsFrom(`${more}<stop offset="1"${cut}`), null, cut);
});

test('stops with their places and nothing round them are a gradient’s; one code with a share is none', () => {
  for (const text of ['#101418 0%, #3cb4c8 30%, #f0c04a 100%', '90deg, #101418, rgb(60 180 200) 30%, #f0c04a', '#101418 0%;\n#3cb4c8 30%;\n#f0c04a 100%;'])
    assert.deepEqual(stopsFrom(text), [[0, '#101418'], [0.3, '#3cb4c8'], [1, '#f0c04a']], text);
  // Each place before its colour, as a person may write it and no CSS does: read all the same, and not without its first.
  for (const text of ['0% #101418, 30% #3cb4c8, 100% #f0c04a', 'linear-gradient(90deg, 0% #101418, #3cb4c8 30%, #f0c04a)', 'radial-gradient(60px 20% at 0 0, 0 #101418, 30% rgb(60 180 200), #f0c04a)'])
    assert.deepEqual(stopsFrom(text), [[0, '#101418'], [0.3, '#3cb4c8'], [1, '#f0c04a']], text);
  assert.deepEqual(stopsFrom('linear-gradient(0% 40% red, blue)'), [[0, '#ff0000'], [0.4, '#ff0000'], [1, '#0000ff']]);
  for (const no of ['linear-gradient(0% brand, #0f0 50%, #00f)', 'radial-gradient(0% brand, #0f0 50%, #00f)', 'linear-gradient(0% #f00 foo, #0f0 50%, #00f)']) assert.equal(stopsFrom(no), null, no);
  // A variable among them is a colour that is not known, though at the beginning of a radial one it may be a size.
  for (const no of ['linear-gradient(0% var(--brand), 50% #0f0, 100% #00f)', 'linear-gradient(90deg, 0% var(--brand), 50% #0f0, 100% #00f)', 'radial-gradient(0% var(--brand), 50% #0f0, #00f)', 'linear-gradient(0% var(--brand), #0f0 50%, #00f)', 'conic-gradient(0deg var(--brand), #0f0 50%, #00f)', 'radial-gradient(circle, 0% var(--brand), #0f0 50%, #00f)'])
    assert.equal(stopsFrom(no), null, no);
  // Angles are places too, in a conic one. One alone is the way it runs, the comma after it left out: it is no place, and the
  // colour beside it is not passed over.
  assert.deepEqual(stopsFrom('conic-gradient(from 45deg, 0deg #f00, .25turn #0f0, 360deg #00f)'), [[0, '#ff0000'], [0.25, '#00ff00'], [1, '#0000ff']]);
  for (const no of ['linear-gradient(90deg #f00, #0f0)', 'linear-gradient(90deg #f00, #0f0, #00f)', 'linear-gradient(90deg #f00, 50% #0f0, 100% #00f)', 'linear-gradient(.25turn #f00 0%, #0f0, #00f)', 'linear-gradient(to right #f00, #0f0, #00f)', 'linear-gradient(to right transparent, #0f0, #00f)'])
    assert.equal(stopsFrom(no), null, no);
  assert.deepEqual([stopsFrom('#ff0000 40%'), stopsFrom('40% #ff0000'), stopsFrom('linear-gradient(#ff0000 40%)')], [null, null, null]);
  assert.deepEqual(stopsFrom('Rust #ff0000 60%, moss #00ff00 30%, sky #0000ff 10%'), [[0, '#ff0000'], [0.5, '#00ff00'], [1, '#0000ff']], 'shares of something else');
});

test('its own CSS reads back as the stops it was written from', () => {
  for (const list of [THREE, [[0, '#ff0000'], [1, '#0000ff']], [[0, '#d2467a'], [0.41, '#2a6fd600'], [0.411, '#f0c04a'], [1, '#101418']]] as ColourStop[][])
    assert.deepEqual(stopsFrom(stopsToCSS(list)), list.map(([at, hex]) => [at, hex]));
  const curve = orderStops(Array.from({ length: 40 }, (_, i) => [i / 39, mixColour(i < 20 ? '#ff0000' : '#00ff00', '#0000ff', Math.abs(Math.sin(i / 5)))] as const));
  const plain = plainStops(curve);
  assert.ok(plain.length < 40 && furthest(sampleStops(plain, 200), sampleStops(curve, 200)) <= 2, `${plain.length}`);
  assert.equal(plainStops(curve, 7).length, 7, 'no more than are asked for');
});

test('no text holds the page: thousands of colours are read, and thinned, in the time of a key', () => {
  let seed = 7;
  const chance = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const any = (): string => `#${Math.floor(chance() * 0xffffff).toString(16).padStart(6, '0')}`;
  // Its colours less and less apart: the one furthest off is always the next, and a thinning can halve nothing.
  const fading = Array.from({ length: 4400 }, (_, i) => `#${Math.round(128 + (i % 2 ? 127 : -127) * (1 - i / 4400)).toString(16).padStart(2, '0').repeat(3)}`);
  const texts = [
    `linear-gradient(${Array.from({ length: 4400 }, any).join(',')})`,
    `linear-gradient(${fading.join(',')})`,
    `linear-gradient(red,${'transparent,'.repeat(3300)}red)`,
    `linear-gradient(${'#fff,#000,'.repeat(3990)}red)`,
    Array.from({ length: 4900 }, any).join(' '),
    '/*'.repeat(19_990),
    `linear-gradient(${'('.repeat(39_000)}`,
    `#${'a'.repeat(39_000)} #fff`,
    `rgb(${'1 '.repeat(19_000)})`,
    `${'fff '.repeat(9_900)}zz`,
    '<stop stop-color="red"/><stop stop-color="#0f0"/>'.repeat(810),
    `<stop stop-color="red"/>${'<stop '.repeat(6_600)}`,
    `<stop${' stop-color'.repeat(3_600)}>`,
    `<stop stop-color${' '.repeat(39_900)}>`,
    `<stop stop-color=${' '.repeat(39_900)}>`,
    `<stop${' stop-color=(('.repeat(2_800)}/>`,
    `<stop style={{${'stopColor:'.repeat(3_900)}}}/>`,
    '<stop/>'.repeat(5_700),
    `linear-gradient(${'0,'.repeat(19_980)}0)`,
    '<a'.repeat(19_990),
    `<${'a'.repeat(39_900)}`,
    '<!--->'.repeat(6_600),
    `#fff 1%${'\n#000 2%,'.repeat(4_400)}#fff 3%`,
  ];
  for (const text of texts) {
    const began = process.hrtime.bigint();
    const read = stopsFrom(text);
    if (read) fewerStops(read, 128);
    const ms = Number(process.hrtime.bigint() - began) / 1e6;
    // Some tens of milliseconds; the first of these took half a minute.
    assert.ok(text.length <= 40_000 && ms < 1500, `${text.slice(0, 30)}: ${ms} ms`);
    if (read) assert.ok(read.length <= 2000, `${read.length}`);
  }
  assert.equal(stopsFrom(texts[0]!)!.length, 128);
  assert.equal(stopsFrom(texts[4]!)!.length, 2000);
  const every = Array.from({ length: 4900 }, any);
  assert.deepEqual([stopsFrom(every.join(' '))![0]![1], stopsFrom(every.join(' '))!.at(-1)![1]], [every[0], every.at(-1)], 'from the first to the last');
});
