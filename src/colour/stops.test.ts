// The sums of a sequence of colours: what is in order is handed back as it is; every change keeps the order, the ends and
// two stops at least; the colours between are the time model's own mix; and the text a gradient is written as reads back
// as the same stops.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mixColour } from '../time/colour.ts';
import { parseColour, toOklab } from './colour.ts';
import { addStop, evenStops, fewerStops, isFine, moveStop, orderStops, paintedStops, plainStops, putStop, recolourStop, removeStop, resolveStops, reverseStops, sampleStops, shownAt, stopReach, stopsFrom, stopsToCSS, widestPlace, type ColourStop } from './stops.ts';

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
  // Over the cube's sixteen steps a side taken five at a time: an even step of lightness (black to white is 1 in 32), and
  // the 8 bits each is written in.
  const levels = [0, 85, 170, 255];
  const cube = levels.flatMap((r) => levels.flatMap((g) => levels.map((b) => `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`)));
  for (const from of cube)
    for (const to of cube) {
      const light = sampleStops([[0, from], [1, to]], 33).map((hex) => toOklab(parseColour(hex)!)[0]);
      const step = Math.max(...light.slice(1).map((l, i) => Math.abs(l - light[i]!)));
      // Near black one step of 8 bits is up to 0.067 of lightness by itself.
      assert.ok(step < 0.0313 + (Math.min(...light) < 0.15 ? 0.04 : 0.012), `${from} to ${to}: ${step}`);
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
  assert.deepEqual([isFine(THREE), isFine(edge), isFine(forty)], [false, true, true]);
  assert.deepEqual(painted.map(([p]) => p), painted.map(([p]) => p).sort((a, b) => a - b));
});

test('as CSS: 33 colours, with their places only where they are not even', () => {
  assert.equal(stopsToCSS([[0, '#ff0000'], [1, '#0000ff']]), `linear-gradient(to right, ${sampleStops([[0, '#ff0000'], [1, '#0000ff']], 33).join(', ')})`);
  assert.match(stopsToCSS([[0, '#ff0000'], [0.41, '#00ff00'], [1, '#0000ff']]), /#00ff00 41%/);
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

test('text read as stops: a CSS gradient with or without places, or a list of codes', () => {
  assert.deepEqual(stopsFrom('background: linear-gradient(90deg, #f00, rgb(0 255 0) 30%, #0000ff80);'), [[0, '#ff0000'], [0.3, '#00ff00'], [1, '#0000ff80']]);
  assert.deepEqual(stopsFrom('radial-gradient(circle at 50% 50%, hsl(0, 100%, 50%), #00f, #fff)'), [[0, '#ff0000'], [0.5, '#0000ff'], [1, '#ffffff']]);
  assert.deepEqual(stopsFrom('linear-gradient(in oklab to right, #f00 0 50%, 60%, #00f 50%)'), [[0, '#ff0000'], [0.5, '#ff0000'], [0.501, '#0000ff'], [1, '#0000ff']]);
  assert.deepEqual(stopsFrom('conic-gradient(from 90deg, #f00 0deg, #0f0 90deg, #00f 1turn)'), [[0, '#ff0000'], [0.25, '#00ff00'], [1, '#0000ff']]);
  // What stands inside the ends stays where it stands; what stands outside is cut.
  assert.deepEqual(stopsFrom('linear-gradient(#f00 25%, #00f 75%)'), [[0, '#ff0000'], [0.25, '#ff0000'], [0.75, '#0000ff'], [1, '#0000ff']]);
  assert.deepEqual(stopsFrom('linear-gradient(#000000 -100%, #ffffff 100%)'), [[0, mixColour('#000000', '#ffffff', 0.5)], [1, '#ffffff']]);
  for (const list of ['#ff0000 #00ff00\n#0000ff', '["#ff0000", "#00ff00", "#0000ff"]', '#ff0000; rgb(0, 255, 0); 0000ff'])
    assert.deepEqual(stopsFrom(list), [[0, '#ff0000'], [0.5, '#00ff00'], [1, '#0000ff']], list);
  for (const no of ['', 'add a bed, facade', '#ff0000', 'linear-gradient(#f00', 'linear-gradient(90deg)', `#f00 #0f0 ${' '.repeat(50_000)}`]) assert.equal(stopsFrom(no), null, no.slice(0, 40));
  assert.equal(stopsFrom(7 as unknown as string), null);
  assert.deepEqual(stopsFrom('https://example.com/264653-2a9d8f-e9c46a'), [[0, '#264653'], [0.5, '#2a9d8f'], [1, '#e9c46a']], 'as an address writes them');
});

test('a gradient is read whole or not at all: CSS’s names and `transparent` too, a variable or a length not', () => {
  assert.deepEqual(stopsFrom('linear-gradient(90deg, red, RebeccaPurple 20%, white)'), [[0, '#ff0000'], [0.2, '#663399'], [1, '#ffffff']]);
  // Gone, a colour is still its neighbour's: no grey is mixed in on the way.
  assert.deepEqual(stopsFrom('linear-gradient(to top, #fff, transparent)'), [[0, '#ffffff'], [1, '#ffffff00']]);
  assert.deepEqual(stopsFrom('linear-gradient(red, transparent 40%, blue)'), [[0, '#ff0000'], [0.4, '#ff000000'], [0.401, '#0000ff00'], [1, '#0000ff']]);
  for (const no of ['linear-gradient(90deg, #f00, var(--brand), #00f)', 'linear-gradient(var(--a), #0f0, #00f)', 'linear-gradient(#f00 10px, #00f 200px)', 'linear-gradient(#f00, currentcolor, #00f)', 'linear-gradient(#f00, color(display-p3 1 0 0), #00f)'])
    assert.equal(stopsFrom(no), null, no);
});

test('its own CSS reads back as the stops it was written from', () => {
  for (const list of [THREE, [[0, '#ff0000'], [1, '#0000ff']], [[0, '#d2467a'], [0.41, '#2a6fd600'], [0.411, '#f0c04a'], [1, '#101418']]] as ColourStop[][])
    assert.deepEqual(stopsFrom(stopsToCSS(list)), list.map(([at, hex]) => [at, hex]));
  const curve = orderStops(Array.from({ length: 40 }, (_, i) => [i / 39, mixColour(i < 20 ? '#ff0000' : '#00ff00', '#0000ff', Math.abs(Math.sin(i / 5)))] as const));
  const plain = plainStops(curve);
  assert.ok(plain.length < 40 && furthest(sampleStops(plain, 200), sampleStops(curve, 200)) <= 2, `${plain.length}`);
});
