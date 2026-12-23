// What a map draws of a length: whole pixels, one of the ground between two scenes, tones by turns from act to act,
// nothing under a pixel, and threads that keep their rows however many there are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FILM, FILM_SECONDS, longFilm } from './film.test-helper.ts';
import { BAND_TALL, bandShapes, ROWS_TALL, threadShapes, type MapShape, type MinimapSpan } from './minimap-draw.ts';

const NONE = new Set<string>();
/** The boxes of a shape: x, y, how wide and how tall. */
const boxesOf = (shape: MapShape | undefined) => [...(shape?.d ?? '').matchAll(/M(-?[\d.]+) (-?[\d.]+)h([\d.]+)v([\d.]+)h-[\d.]+z/g)].map(([, x, y, w, h]) => ({ x: Number(x), y: Number(y), w: Number(w), h: Number(h) }));
const toned = (shapes: readonly MapShape[], tone: string, dim = false) => boxesOf(shapes.find((shape) => shape.tone === tone && shape.dim === dim));
const spansOf = (scenes: readonly { id: string; seconds: number }[], group?: (i: number) => number): MinimapSpan[] => {
  let from = 0;
  return scenes.map(({ id, seconds }, i) => {
    const span = { id, from, to: from + seconds, ...(group ? { group: group(i) } : {}) };
    from = span.to;
    return span;
  });
};
const scale = (length: number, wide: number) => (t: number) => (t / length) * wide;

test('scenes stand at their true scale on whole pixels, one of the ground between two, nothing under a pixel', () => {
  for (const wide of [336, 736, 1216]) {
    const spans = spansOf(FILM, (i) => Math.floor(i / 7));
    const at = scale(FILM_SECONDS, wide);
    const shapes = bandShapes(spans, at, { dim: NONE, joined: false });
    const drawn = [...toned(shapes, 'a'), ...toned(shapes, 'b')].sort((a, b) => a.x - b.x);
    assert.ok(drawn.length > 25, `${drawn.length} parts at ${wide}`);
    for (const { x, y, w, h } of drawn) {
      assert.ok(Number.isInteger(x) && Number.isInteger(w) && w >= 1, `${x} ${w}`);
      assert.deepEqual([y, h], [0, BAND_TALL]);
    }
    drawn.slice(1).forEach((part, i) => assert.ok(part.x - (drawn[i]!.x + drawn[i]!.w) >= 1, 'the ground between'));
    assert.equal(drawn[0]!.x, 0);
    assert.equal(drawn.at(-1)!.x + drawn.at(-1)!.w, wide, 'the last reaches the end');
    // A scene that can be told apart starts where it starts, unless it is drawn with a short one before it.
    const long = (span: MinimapSpan | undefined): boolean => !span || at(span.to) - at(span.from) > 3;
    const alone = spans.filter((span, i) => long(span) && long(spans[i - 1]));
    assert.ok(alone.length > 20, `${alone.length} at ${wide}`);
    for (const span of alone) assert.ok(drawn.some((part) => part.x === Math.round(at(span.from))), span.id);
  }
});

test('tones take turns from act to act, and from scene to scene in a film without acts', () => {
  const four = [1, 2, 3, 4].map((n) => ({ id: `s${n}`, seconds: 10 }));
  const acts = bandShapes(spansOf(four, (i) => (i < 2 ? 0 : 1)), scale(40, 400), { dim: NONE, joined: false });
  assert.deepEqual(toned(acts, 'a'), [{ x: 0, y: 0, w: 99, h: 8 }, { x: 100, y: 0, w: 99, h: 8 }]);
  assert.deepEqual(toned(acts, 'b'), [{ x: 200, y: 0, w: 99, h: 8 }, { x: 300, y: 0, w: 100, h: 8 }]);
  const none = bandShapes(spansOf(four), scale(40, 400), { dim: NONE, joined: false });
  assert.deepEqual([toned(none, 'a').map((p) => p.x), toned(none, 'b').map((p) => p.x)], [[0, 200], [100, 300]]);
});

test('joined, an act is one part; a scene that is left out, or open, still shows as itself', () => {
  const six = [1, 2, 3, 4, 5, 6].map((n) => ({ id: `s${n}`, seconds: 10 }));
  const spans = spansOf(six, (i) => (i < 3 ? 0 : 1));
  const at = scale(60, 600);
  const shapes = bandShapes(spans, at, { dim: NONE, joined: true });
  assert.deepEqual([toned(shapes, 'a'), toned(shapes, 'b')], [[{ x: 0, y: 0, w: 298, h: 8 }], [{ x: 300, y: 0, w: 300, h: 8 }]]);
  const found = bandShapes(spans, at, { open: 's5', dim: new Set(['s1', 's2', 's4', 's5', 's6']), joined: true });
  assert.deepEqual([toned(found, 'a'), toned(found, 'a', true)], [[{ x: 200, y: 0, w: 98, h: 8 }], [{ x: 0, y: 0, w: 199, h: 8 }]]);
  assert.deepEqual(toned(found, 'b', true), [{ x: 300, y: 0, w: 300, h: 8 }], 'its act has one tone still');
  assert.deepEqual(toned(found, 'open', true), [{ x: 400, y: 0, w: 99, h: 8 }]);
  assert.equal(found.at(-1)!.tone, 'open', 'over the rest');
});

test('a thousand scenes too short to tell apart are still a band; the open one is found however short it is', () => {
  const many = longFilm(1000);
  const length = many.reduce((sum, s) => sum + s.seconds, 0);
  for (const spans of [spansOf(many), spansOf(many, (i) => Math.floor(i / 100))]) {
    const shapes = bandShapes(spans, scale(length, 700), { open: many[500]!.id, dim: NONE, joined: false });
    const wide = [...toned(shapes, 'a'), ...toned(shapes, 'b')].reduce((sum, { w }) => sum + w, 0);
    assert.ok(wide > 350, `${wide} of 700 px are drawn`);
    assert.equal(toned(shapes, 'open')[0]!.w >= 2, true);
  }
  const last = bandShapes([{ id: 'a', from: 0, to: 99.99 }, { id: 'b', from: 99.99, to: 100 }], scale(100, 400), { open: 'b', dim: NONE, joined: false });
  assert.deepEqual(toned(last, 'open'), [{ x: 398, y: 0, w: 2, h: 8 }], 'and stays on the map at its end');
});

test('bars are threads on their rows, each in its hue, 1.5 px apart while they are few', () => {
  const bars = (count: number): MinimapSpan[] => Array.from({ length: count }, (_, row) => ({ id: `b${row}`, from: row, to: row + 2, row: row * 3, hue: ((row % 7) + 1) as 1 }));
  const rowsOf = (shapes: readonly MapShape[]) => shapes.flatMap((s) => boxesOf(s)).sort((a, b) => a.y - b.y);
  for (let count = 1; count <= 8; count += 1) {
    const rows = rowsOf(threadShapes(bars(count), scale(20, 400), { dim: NONE }));
    assert.equal(rows.length, count);
    assert.ok(rows[0]!.y >= 0 && rows.at(-1)!.y + 1.5 <= ROWS_TALL, `${count} rows are inside`);
    rows.slice(1).forEach((row, i) => assert.ok(row.y - rows[i]!.y >= 1.5, 'never over one another'));
    if (count <= 4) rows.slice(1).forEach((row, i) => assert.equal(row.y - rows[i]!.y, 3));
    for (const { h } of rows) assert.equal(h, 1.5);
  }
  const shapes = threadShapes([{ id: 'a', from: 0, to: 4, row: 0, hue: 2 }, { id: 'b', from: 2, to: 2.001, row: 1 }], scale(20, 400), { dim: new Set(['b']) });
  assert.deepEqual(shapes.map(({ tone, dim }) => [tone, dim]), [['2', false], ['group', true]]);
  assert.equal(toned(shapes, 'group', true)[0]!.w, 1, 'never under a pixel');
});

test('past eight rows the rest are drawn together on the last, once where they overlap', () => {
  const bars: MinimapSpan[] = Array.from({ length: 30 }, (_, row) => ({ id: `b${row}`, from: row < 20 ? 0 : 12, to: row < 20 ? 6 : 20, row, hue: 1 }));
  const shapes = threadShapes(bars, scale(20, 400), { dim: NONE });
  assert.equal(toned(shapes, '1').length, 7);
  assert.deepEqual(toned(shapes, 'rest').map(({ x, w }) => [x, w]), [[0, 120], [240, 160]]);
  assert.ok(toned(shapes, 'rest')[0]!.y > Math.max(...toned(shapes, '1').map(({ y }) => y)));
});
