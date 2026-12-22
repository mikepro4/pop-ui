// Markers and the work area as data: moments that stay on their frames at every rate, a list that hands back one marker
// and leaves the others alone, a span that is turned about and never under a frame, and flags that share the ruler.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaIn, asideOf, changed, endOf, hued, inPlaceOf, longest, madeLong, markersIn, momentOf, movedArea, movedEnd, nextName, NUB_PX, putBack, sameArea, tabsOf, withEnd, type Marker, type WorkArea } from './markers-model.ts';

const RATES = [23.976, 24, 25, 29.97, 30, 59.94, 60, 120];
const mark = (id: string, t: number, more: Partial<Marker> = {}): Marker => ({ id, t, name: id.toUpperCase(), ...more });

test('a moment is kept on its frame to a millionth, and comes back to the same frame from what is stored, typed or shown', () => {
  for (const fps of RATES)
    for (const frame of [0, 1, 7, 33, 100, 719, 2397]) {
      const t = momentOf(frame / fps, fps, 600);
      assert.equal(t, Math.round((frame / fps) * 1e6) / 1e6 + 0, `${fps}: no dust`);
      assert.equal(momentOf(t, fps, 600), t, `${fps}: again`);
      assert.equal(momentOf(Number(t.toFixed(3)), fps, 600), t, `${fps}: typed as it is shown`);
      // A frame on and a frame back, by the keys or by a drag, is a frame at any zoom.
      const on = momentOf(t + 1 / fps, fps, 600);
      assert.equal(Math.round(on * fps), frame + 1);
      assert.equal(momentOf(on - 1 / fps, fps, 600), t);
    }
  assert.equal(momentOf(9, 24, 4), 4);
  assert.equal(momentOf(-1, 24, 4), 0);
  assert.ok(Object.is(momentOf(-0.001, 24, 4), 0), 'never a minus nought');
  assert.equal(momentOf(9, 24, 10 / 3), 3.333333, 'a length that is no frame’s: its end, as it is stored');
});

test('a list hands back one marker as it was, and leaves what others have done meanwhile', () => {
  const [a, b, c, d] = [mark('a', 1), mark('b', 2), mark('c', 3), mark('d', 4)] as const;
  const moved = { ...b, t: 2.5 };
  assert.deepEqual(changed([a, b, c], moved), [a, moved, c]);
  const list = [a, c];
  assert.equal(changed(list, moved), list, 'none of that id: the list itself');
  for (const [now, before, back, why] of [
    [[a, moved, c], [a, b, c], [a, b, c], 'moved'],
    [[a, moved, c, d], [a, b, c], [a, b, c, d], 'moved while another came'],
    [[moved, c], [a, b, c], [b, c], 'moved while another went'],
    [[a, c], [a, b, c], [a, b, c], 'deleted: there again, where it stood'],
    [[a, d], [a, b, c, d], [a, b, d], 'deleted, and the one after it went too'],
    [[a], [a, b, c], [a, b], 'deleted, and nothing after it is left'],
    [[a, b], [a], [a], 'added: gone'],
  ] as const)
    assert.deepEqual(putBack(now, before, 'b'), back, why);
});

test('two of one name are two; a new one is numbered past the names in use', () => {
  const named = (n: number): string => `Marker ${n}`;
  assert.equal(nextName([], named), 'Marker 1');
  assert.equal(nextName([mark('a', 0), mark('b', 1)], named), 'Marker 3');
  assert.equal(nextName([mark('a', 0, { name: 'Marker 2' })], named), 'Marker 3', 'the first two were made, and the first deleted');
  assert.equal(nextName([mark('a', 0, { name: 'Marker 3' }), mark('b', 0, { name: 'Marker 4' })], named), 'Marker 5');
  assert.equal(nextName([mark('a', 0, { name: 'Marker' })], () => 'Marker'), 'Marker', 'words that number nothing');
});

test('a length and a hue are there or not at all: a moment again has no length of nought', () => {
  const a = mark('a', 1);
  assert.deepEqual(madeLong(a, 0.5000004), { ...a, long: 0.5 });
  assert.deepEqual(madeLong({ ...a, long: 2 }, 0), a);
  assert.ok(!('long' in madeLong({ ...a, long: 2 }, 0)));
  assert.deepEqual(hued(a, 4), { ...a, hue: 4 });
  assert.ok(!('hue' in hued({ ...a, hue: 4 }, undefined)));
  assert.equal(endOf(a), 1);
  assert.equal(endOf({ ...a, long: 0.5 }), 1.5);
  assert.equal(endOf({ ...a, long: -0.5 }), 1, 'a length under nought, from data that was not checked, is none');
  assert.deepEqual([longest(mark('a', 2), 3.36), longest(mark('a', 2, { long: 5 }), 3), longest(mark('a', 4), 3)], [1.36, 5, 0], 'with no dust; and what runs past the end already is as long as it is');
});

test('the markers of a length are those inside it, by their moments; two of one frame as they are given', () => {
  const list = [mark('late', 5), mark('b', 2), mark('first', 0), mark('a', 2), mark('end', 4), mark('nowhere', NaN), mark('early', -1)];
  assert.deepEqual(markersIn(list, 4).map((m) => m.id), ['first', 'b', 'a', 'end']);
  assert.deepEqual(markersIn(list, 5).map((m) => m.id), ['first', 'b', 'a', 'end', 'late'], 'there again when the scene is longer');
  assert.equal(markersIn([mark('end', momentOf(17 / 3, 24, 17 / 3))], 17 / 3).length, 1, 'one at an end that is stored a millionth past it');
});

test('one that goes leaves its place to the next, else to the one before', () => {
  const order = ['a', 'b', 'c', 'd'];
  const left = (...ids: string[]) => (id: string): boolean => ids.includes(id);
  assert.equal(inPlaceOf('b', order, left('a', 'c', 'd')), 'c');
  assert.equal(inPlaceOf('b', order, left('a', 'd')), 'd');
  assert.equal(inPlaceOf('d', order, left('a', 'b', 'c')), 'c');
  assert.equal(inPlaceOf('d', order, left('a')), 'a');
  assert.equal(inPlaceOf('a', order, left()), undefined);
});

test('the span is drawn inside the length, its start first; none that is all outside or has no length', () => {
  assert.deepEqual(areaIn({ from: 1, to: 2 }, 4), { from: 1, to: 2 });
  assert.deepEqual(areaIn({ from: 2, to: 1 }, 4), { from: 1, to: 2 });
  assert.deepEqual(areaIn({ from: 1, to: 9 }, 4), { from: 1, to: 4 }, 'a scene made shorter');
  assert.deepEqual(areaIn({ from: 1, to: Infinity }, 4), { from: 1, to: 4 });
  for (const area of [null, undefined, { from: 5, to: 9 }, { from: 2, to: 2 }, { from: NaN, to: 2 }]) assert.equal(areaIn(area, 4), null);
});

test('an end of the span goes to a frame, turns the span about past the other end, and never comes nearer than a frame', () => {
  const area: WorkArea = { from: 1, to: 2 };
  const F = 1 / 24;
  const near = (got: WorkArea, from: number, to: number, why: string): void => assert.deepEqual(got, { from: momentOf(from, 24, 4), to: momentOf(to, 24, 4) }, why);
  near(withEnd(area, 'from', 0.51, 24, 4), 0.5, 2, 'its start');
  near(withEnd(area, 'to', 3.99, 24, 4), 1, 4, 'its end');
  near(withEnd(area, 'from', 3, 24, 4), 2, 3, 'its start taken past its end');
  near(withEnd(area, 'to', 0.5, 24, 4), 0.5, 1, 'its end taken before its start');
  // Meeting: a grip stops a frame short, and what the keys set stands where they were pressed.
  near(withEnd(area, 'from', 2, 24, 4), 2 - F, 2, 'a grip against the end');
  near(withEnd(area, 'to', 1.01, 24, 4), 1, 1 + F, 'a grip against the start');
  near(withEnd(area, 'from', 2, 24, 4, 'moved'), 2, 2 + F, 'Loop from here, where it ends');
  near(withEnd(area, 'to', 1, 24, 4, 'moved'), 1 - F, 1, 'Loop to here, where it starts');
  near(withEnd({ from: 0, to: 4 }, 'from', 4, 24, 4, 'moved'), 4 - F, 4, 'at the very end there is no frame after');
  near(withEnd({ from: 0, to: 4 }, 'to', 0, 24, 4, 'moved'), 0, F, 'at the very start there is none before');
  near(withEnd({ from: 0, to: 4 }, 'to', 0, 24, 4), 0, F, 'nor for a grip');
  for (const fps of RATES) {
    const one = withEnd({ from: 0, to: 4 }, 'to', 0, fps, 4);
    assert.equal(Math.round((one.to - one.from) * fps), 1, `${fps}: one frame`);
    const kept = withEnd(one, 'to', one.to, fps, 4);
    assert.ok(sameArea(kept, one), `${fps}: a frame long is let be`);
  }
  // A frame between two moments as they are stored may be a millionth short of one, and one moment may be two numbers.
  assert.deepEqual(withEnd({ from: 0, to: 0.066667 }, 'from', 0.1, 30, 4), { from: 0.066667, to: 0.1 }, 'a frame past the other end is past it');
  assert.equal(withEnd({ from: 0, to: 2 / 30 }, 'from', 2 / 30, 30, 4).from, 0.033333, 'the same moment, given as a fraction: no span of nothing');
  assert.deepEqual(withEnd({ from: 0.1, to: 2 }, 'to', 3, 24, 4), { from: 0.1, to: 3 }, 'an end that is not moved stays as it was given, off its frame too');
});

test('an end taken past the other has become that one, whatever is dragged and however far', () => {
  const area: WorkArea = { from: 1, to: 3 };
  for (const [end, t, now] of [
    ['from', 0.5, 'from'],
    ['from', 2.9, 'from'],
    ['from', 3, 'from'],
    ['from', 3.5, 'to'],
    ['to', 3.5, 'to'],
    ['to', 1, 'to'],
    ['to', 0.5, 'from'],
    ['to', 0, 'from'],
  ] as const)
    assert.equal(movedEnd(area, end, withEnd(area, end, t, 24, 4)), now, `${end} at ${t}`);
});

test('the whole span moves as long as it was, and stops at the ends of the length', () => {
  assert.deepEqual(movedArea({ from: 1, to: 2 }, 0.51, 24, 4), { from: 1.5, to: 2.5 });
  assert.deepEqual(movedArea({ from: 1, to: 2 }, 9, 24, 4), { from: 3, to: 4 });
  assert.deepEqual(movedArea({ from: 1, to: 2 }, -9, 24, 4), { from: 0, to: 1 });
  for (const fps of RATES) {
    let area = withEnd({ from: 0, to: 4 }, 'to', 1, fps, 4);
    const frames = Math.round((area.to - area.from) * fps);
    for (let i = 0; i < 20; i += 1) area = movedArea(area, 1 / fps, fps, 4);
    assert.equal(Math.round(area.from * fps), 20, `${fps}: twenty frames on`);
    assert.equal(Math.round((area.to - area.from) * fps), frames, `${fps}: as long as it was`);
  }
  assert.ok(sameArea({ from: 1, to: 2 }, { from: 1, to: 2 }) && !sameArea({ from: 1, to: 2 }, null) && sameArea(null, null));
  assert.ok(!sameArea({ from: 1, to: 2 }, { from: 1, to: 2.5 }) && !sameArea({ from: 1, to: 2 }, { from: 0.5, to: 2 }));
  assert.ok(sameArea({ from: 1, to: 2 }, { from: 1.000001, to: 1.999999 }), 'a millionth is how it is stored, not a change');
});

test('each name has the room up to the next flag; with none for a word it is a mark, and those of one moment stand side by side', () => {
  const at = (...ts: number[]): Marker[] => ts.map((t, i) => mark(`m${i}`, t));
  const [a, b, c] = tabsOf(at(0.5, 1.5, 1.6), 100, 4);
  assert.deepEqual(a, { room: 1, nub: false, before: false, step: 0 });
  assert.equal(b!.nub, true, 'ten pixels to the next');
  assert.deepEqual([c!.nub, c!.before], [false, false]);
  assert.equal(tabsOf(at(1.5, 1.6), 1000, 4)[0]!.nub, false, 'nearer in, there is room for its name');
  // Three on one frame, and one a hundredth on.
  const same = tabsOf(at(1, 1, 1.01, 3), 100, 4);
  assert.deepEqual(same.map((x) => [x.step, x.nub]), [[0, true], [1, true], [2, false], [0, false]]);
  assert.equal(same[2]!.room, 2);
  assert.ok(same[2]!.room * 100 - 2 * NUB_PX > 34);
  const crowd = tabsOf(at(...Array.from({ length: 12 }, () => 2)), 100, 4);
  assert.deepEqual(crowd.map((x) => x.step), [0, 1, 2, 3, 4, 5, 6, 7, 7, 7, 7, 7], 'past eight they lie on one another');
});

test('near the end of the lanes a name stands before its line, and shares the gap with the flag there', () => {
  const at = (...ts: number[]): Marker[] => ts.map((t, i) => mark(`m${i}`, t));
  const [a, b] = tabsOf(at(3, 4), 100, 4);
  assert.deepEqual(b, { room: 0.5, nub: false, before: true, step: 0 });
  assert.deepEqual(a, { room: 0.5, nub: false, before: false, step: 0 }, 'half the gap for each');
  assert.deepEqual(tabsOf(at(4), 100, 4)[0], { room: 4, nub: false, before: true, step: 0 }, 'all the room there is, when it is alone');
  assert.equal(tabsOf(at(3.5), 100, 4)[0]!.before, false, 'room enough after it');
  assert.deepEqual([3.55, 3.57].map((t) => tabsOf(at(t), 100, 4)[0]!.before), [false, true], '56 pixels are enough, with the lanes’ margin');
  const close = tabsOf(at(3.9, 4), 100, 4);
  assert.deepEqual(close.map((x) => [x.before, x.nub]), [[false, true], [false, true]], 'no more room before it than after: it stays, a mark');
  assert.deepEqual(tabsOf([], 100, 4), []);
});

test('a name that stands aside for what is over it keeps the room that is left: a mark, or nothing at all', () => {
  const [tab] = tabsOf([mark('a', 1), mark('b', 2)], 100, 4) as [ReturnType<typeof tabsOf>[number]];
  assert.deepEqual(asideOf(tab, 20, 100), tab, 'eighty pixels: a word');
  assert.deepEqual(asideOf(tab, 70, 100), { ...tab, nub: true }, 'thirty: a mark');
  assert.ok(asideOf(tab, 95, 100) === null, 'five: it stays where it is');
  assert.deepEqual(asideOf({ ...tab, step: 2 }, 20, 100), { ...tab, step: 2 }, 'the marks before it take their share');
  assert.equal(asideOf({ ...tab, step: 2 }, 50, 100)?.nub, true);
});
