// The curve editor's mathematics: easy ease, hold twice, flatten, a joined key's speed carried through, joining, keys
// held inside their neighbours, and the speed graph's pair read both ways.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bezierOf } from '../time/ease.ts';
import { applyMoves, stored } from '../time/moves.ts';
import { speedAt } from '../time/track.ts';
import type { Key, Track } from '../time/types.ts';
import { carrySpeed, easeEvery, easyEase, flatten, handlesOf, joinKey, moveKeys, onFrame, ordered, segmentInto, setSegment, speedsOf, stepOf, strongerEvery, toggleHold, valueRounder, withSpeed } from './curve-math.ts';
import { rangeOf } from './curve-layout.ts';

const track = (keys: Key[]): Track => ({ id: 'opacity', keys });
const three = (): Track =>
  track([
    { id: 'a', t: 0, v: 0, ease: 'linear' },
    { id: 'b', t: 1, v: 100, ease: 'cubic-bezier(0.2, 0.1, 0.8, 0.6)' },
    { id: 'c', t: 2, v: 40, ease: 'cubic-bezier(0.3, 0.2, 0.7, 0.9)' },
  ]);
const apply = (t: Track, moves: ReturnType<typeof easyEase>): Track => applyMoves([t], moves)[0]!;

test('F9 on two keys writes (x2 2/3, y2 1) arriving and (1/3, 0) leaving', () => {
  const t = three();
  const after = apply(t, easyEase('opacity', ordered(t), new Set(['a', 'b']), 'both'));
  const b = bezierOf(after.keys.find((k) => k.id === 'b')!.ease)!;
  const c = bezierOf(after.keys.find((k) => k.id === 'c')!.ease)!;
  // a → b: leaving a (chosen) and arriving at b (chosen).
  assert.deepEqual(b, [0.3333, 0, 0.6667, 1]);
  // b → c: leaving b only; c keeps its arriving handle.
  assert.deepEqual(c, [0.3333, 0, 0.7, 0.9]);
});

test('ease in touches the arriving side only, ease out the leaving side', () => {
  const t = three();
  const inn = apply(t, easyEase('opacity', ordered(t), new Set(['b']), 'in'));
  assert.deepEqual(bezierOf(inn.keys[1]!.ease), [0.2, 0.1, 0.6667, 1]);
  assert.equal(inn.keys[2]!.ease, t.keys[2]!.ease);
  const out = apply(t, easyEase('opacity', ordered(t), new Set(['b']), 'out'));
  assert.equal(out.keys[1]!.ease, t.keys[1]!.ease);
  assert.deepEqual(bezierOf(out.keys[2]!.ease), [0.3333, 0, 0.7, 0.9]);
});

test('H twice returns the easings', () => {
  const t = three();
  const chosen = new Set(['b', 'c']);
  const first = toggleHold('opacity', ordered(t), chosen, new Map());
  const held = apply(t, first.moves);
  assert.deepEqual(held.keys.map((k) => k.ease), ['linear', 'hold', 'hold']);
  const second = toggleHold('opacity', ordered(held), chosen, first.kept);
  const back = apply(held, second.moves);
  assert.deepEqual(back.keys.map((k) => k.ease), t.keys.map((k) => k.ease));
});

test('flatten lays both handles of a chosen key level, keeping each influence', () => {
  const t = three();
  const after = apply(t, flatten('opacity', ordered(t), new Set(['b'])));
  assert.deepEqual(bezierOf(after.keys[1]!.ease), [0.2, 0.1, 0.8, 1]);
  assert.deepEqual(bezierOf(after.keys[2]!.ease), [0.3, 0, 0.7, 0.9]);
  // Read a little either side of the keyframe, past SAME_MOMENT (1e-5), so each side's own segment is read.
  assert.ok(Math.abs(speedAt(after, 1 - 2e-5)) < 0.05 && Math.abs(speedAt(after, 1 + 2e-5)) < 0.05);
  assert.ok(Math.abs(speedAt(t, 1 - 2e-5)) > 1, 'it was not still before');
});

test('a handle dragged across a joined key moves the neighbour’s handle so the speed carries through the key', () => {
  const t = three();
  t.keys = t.keys.map((k) => (k.id === 'b' ? { ...k, tie: true } : k));
  const keys = ordered(t);
  // The second handle of a → b moves; b is joined, so b → c's first handle follows.
  const moves = setSegment('opacity', keys, 1, [0.2, 0.1, 0.55, 0.8], 'in');
  const after = apply(t, moves);
  const k = ordered(after);
  const into = speedsOf(segmentInto(k, 1)!, handlesOf(k[1]!.ease)).inSpeed;
  const out = speedsOf(segmentInto(k, 2)!, handlesOf(k[2]!.ease)).outSpeed;
  // Four decimals of the stored spelling bound how close the two can be: |Δy| ≤ 0.00005 at a speed of rate ÷ influence.
  const bound = (0.00005 * Math.abs(60 / 1)) / handlesOf(k[2]!.ease)[0];
  assert.ok(Math.abs(into - out) <= bound, `${into} and ${out}`);
  // The model reads the same speeds on either side of the key.
  // The model reads the same speeds on either side of the keyframe: 2e-5 s away on each side (past SAME_MOMENT, so the
  // arriving segment and the leaving one are read), within the bound and what 2e-5 s of curvature adds.
  const before = speedAt(after, 1 - 2e-5);
  const later = speedAt(after, 1 + 2e-5);
  assert.ok(Math.abs(before - into) < 0.05 && Math.abs(later - out) < 0.05, `${before} ${later}`);
  assert.ok(Math.abs(before - later) <= bound + 0.1);
  // ⌥ Drag: the key is broken, the neighbour stays.
  const alone = apply(t, setSegment('opacity', keys, 1, [0.2, 0.1, 0.55, 0.8], 'in', true));
  assert.equal(alone.keys[1]!.tie, undefined);
  assert.equal(alone.keys[2]!.ease, t.keys[2]!.ease);
});

test('joining a key gives both sides the mean speed; breaking takes the tie away', () => {
  const t = three();
  const joined = apply(t, joinKey('opacity', ordered(t), 'b', true));
  assert.equal(joined.keys[1]!.tie, true);
  const k = ordered(joined);
  const a = speedsOf(segmentInto(k, 1)!, handlesOf(k[1]!.ease)).inSpeed;
  const b = speedsOf(segmentInto(k, 2)!, handlesOf(k[2]!.ease)).outSpeed;
  assert.ok(Math.abs(a - b) < 0.05, `${a} ${b}`);
  const broken = apply(joined, joinKey('opacity', k, 'b', false));
  assert.equal(broken.keys[1]!.tie, undefined);
});

test('a key cannot pass its neighbour: it is held a frame inside it, and inside 0 and the length', () => {
  const t = three();
  const moves = moveKeys('opacity', ordered(t), new Set(['b']), 5, 0, 1 / 24, 3);
  assert.ok(Math.abs(moves[0]!.t - (2 - 1 / 24)) < 1e-9);
  const back = moveKeys('opacity', ordered(t), new Set(['a']), -2, 0, 1 / 24, 3);
  assert.equal(back[0]!.t, 0);
  // Two chosen keys move together by the shift both allow.
  const both = moveKeys('opacity', ordered(t), new Set(['b', 'c']), 5, 10, 1 / 24, 2.5);
  assert.deepEqual(both.map((m) => Math.round(m.t * 1000) / 1000), [1.5, 2.5]);
  assert.deepEqual(both.map((m) => m.v), [110, 50]);
});

test('the speed graph’s pair: influence and speed read from the handles and written back to the same curve', () => {
  const t = three();
  const seg = segmentInto(ordered(t), 1)!;
  const h = handlesOf(t.keys[1]!.ease);
  const s = speedsOf(seg, h);
  assert.ok(Math.abs(s.outInfluence - 0.2) < 1e-12 && Math.abs(s.outSpeed - 50) < 1e-9);
  const back = withSpeed(seg, h, 'out', s.outInfluence, s.outSpeed);
  assert.deepEqual(back, h);
  const faster = withSpeed(seg, h, 'out', 0.2, 100);
  assert.deepEqual(faster, [0.2, 0.2, 0.8, 0.6]);
  const into = withSpeed(seg, h, 'in', 0.2, s.inSpeed);
  assert.deepEqual(into.map((n) => Math.round(n * 1e4) / 1e4), [0.2, 0.1, 0.8, 0.6]);
});

test('a preset for every chosen key, a step stronger, and the step of a unit', () => {
  const t = three();
  const moves = easeEvery('opacity', ordered(t), new Set(['a', 'b', 'c']), 'out');
  assert.deepEqual(moves.map((m) => m.key), ['b', 'c'], 'the first key arrives with nothing');
  const preset = track([
    { id: 'a', t: 0, v: 0, ease: 'linear' },
    { id: 'b', t: 1, v: 1, ease: 'cubic-bezier(0.25, 1, 0.5, 1)' },
  ]);
  const stronger = strongerEvery('opacity', ordered(preset), new Set(['b']), 1);
  assert.equal(stronger[0]!.ease, 'cubic-bezier(0.22, 1, 0.36, 1)');
  assert.equal(stepOf(ordered(t)), 1);
  assert.equal(stepOf([{ id: 'x', t: 0, v: 0.5, ease: 'linear' }, { id: 'y', t: 1, v: 1, ease: 'linear' }]), 0.01);
});

test('a joined keyframe never changes the kind of its neighbour: a spring, steps, hold or points is left byte for byte, and the keyframe is not joined', () => {
  for (const other of ['spring(0.6, 0.3)', 'steps(4)', 'hold', 'curve(0.2, 0, 0.3, 1, 0.5, 0.6, 0.7, 0.6, 0.9, 1)']) {
    const t = track([
      { id: 'a', t: 0, v: 0, ease: 'linear' },
      { id: 'b', t: 1, v: 100, ease: 'cubic-bezier(0.3, 0.2, 0.6, 0.9)', tie: true },
      { id: 'c', t: 2, v: 40, ease: other },
    ]);
    const unjoined: string[] = [];
    const moves = setSegment('opacity', ordered(t), 1, [0.3, 0.2, 0.5, 0.7], 'in', false, unjoined);
    const after = apply(t, moves);
    assert.equal(after.keys[2]!.ease, other, other);
    assert.equal(after.keys[1]!.tie, undefined, `${other}: not joined any more`);
    assert.deepEqual(unjoined, ['b'], `${other}: said`);
    const cannot: string[] = [];
    assert.deepEqual(joinKey('opacity', ordered({ ...t, keys: t.keys.map((k) => ({ ...k, tie: false })) }), 'b', true, cannot), []);
    assert.deepEqual(cannot, ['b']);
  }
});

test('a straight neighbour carries a joined keyframe’s speed: it becomes the curve that meets it, and the keyframe stays joined', () => {
  const t = track([
    { id: 'a', t: 0, v: 0, ease: 'linear' },
    { id: 'b', t: 1, v: 100, ease: 'cubic-bezier(0.3, 0.2, 0.6, 0.9)', tie: true },
    { id: 'c', t: 2, v: 160, ease: 'linear' },
  ]);
  // A drag of the segment into b: the straight segment after it takes the speed.
  const unjoined: string[] = [];
  const k = ordered(apply(t, setSegment('opacity', ordered(t), 1, [0.3, 0.2, 0.5, 0.7], 'in', false, unjoined)));
  assert.deepEqual(unjoined, []);
  assert.equal(k[1]!.tie, true);
  assert.match(k[2]!.ease, /^cubic-bezier\(/);
  const into = speedsOf(segmentInto(k, 1)!, handlesOf(k[1]!.ease)).inSpeed;
  const out = speedsOf(segmentInto(k, 2)!, handlesOf(k[2]!.ease)).outSpeed;
  assert.ok(Math.abs(into - out) <= (5e-5 * 60) / handlesOf(k[2]!.ease)[0] + 1e-9, `${into} vs ${out}`);
  // Joining a keyframe between a curve and a straight line: both sides take the mean speed.
  const loose = { ...t, keys: t.keys.map((key) => ({ ...key, tie: false })) };
  const cannot: string[] = [];
  const joined = ordered(apply(loose, joinKey('opacity', ordered(loose), 'b', true, cannot)));
  assert.deepEqual(cannot, []);
  assert.equal(joined[1]!.tie, true);
  const a = speedsOf(segmentInto(joined, 1)!, handlesOf(joined[1]!.ease)).inSpeed;
  const b = speedsOf(segmentInto(joined, 2)!, handlesOf(joined[2]!.ease)).outSpeed;
  assert.ok(Math.abs(a - b) < 0.05, `${a} ${b}`);
});

test('across a joined keyframe the speeds meet within what four decimals allow (5e-5 × |rate| ÷ influence), over a grid of drags', () => {
  let cases = 0;
  let unjoinedCases = 0;
  for (const dvAfter of [-90, -30, -5, 5, 30, 300])
    for (const dtAfter of [0.1, 0.5, 2])
      for (let x2 = 0.05; x2 < 0.99; x2 += 0.07)
        for (let y2 = -1; y2 <= 2; y2 += 0.17) {
          const t = track([
            { id: 'a', t: 0, v: 0, ease: 'linear' },
            { id: 'b', t: 1, v: 100, ease: 'cubic-bezier(0.3, 0.2, 0.6, 0.9)', tie: true },
            { id: 'c', t: 1 + dtAfter, v: 100 + dvAfter, ease: 'cubic-bezier(0.3333, 0.5, 0.7, 1)' },
          ]);
          const h = [0.3, 0.2, Math.round(x2 * 1e4) / 1e4, Math.round(y2 * 1e4) / 1e4] as const;
          const unjoined: string[] = [];
          const k = ordered(apply(t, setSegment('opacity', ordered(t), 1, h, 'in', false, unjoined)));
          cases++;
          if (unjoined.length) {
            unjoinedCases++;
            assert.equal(k[1]!.tie, undefined);
            continue;
          }
          const into = speedsOf(segmentInto(k, 1)!, handlesOf(k[1]!.ease)).inSpeed;
          const out = speedsOf(segmentInto(k, 2)!, handlesOf(k[2]!.ease)).outSpeed;
          const share = handlesOf(k[2]!.ease)[0];
          const bound = (5e-5 * Math.abs(dvAfter / dtAfter)) / share;
          assert.ok(Math.abs(into - out) <= bound + 1e-9, `dv ${dvAfter} dt ${dtAfter} h ${h}: ${into} vs ${out} (bound ${bound})`);
        }
  assert.ok(cases > 1000);
  // Not joined only where the neighbour cannot meet the speed at all (an influence under a ten-thousandth).
  assert.ok(unjoinedCases < cases / 20, `${unjoinedCases} of ${cases} could not be joined`);
});

test('a flat neighbour meets only a speed of 0: otherwise the keyframe is not joined; when the height would pass ±4 the influence is shortened', () => {
  const flat = track([
    { id: 'a', t: 0, v: 0, ease: 'linear' },
    { id: 'b', t: 1, v: 100, ease: 'cubic-bezier(0.3, 0.2, 0.6, 0.9)' },
    { id: 'c', t: 2, v: 100, ease: 'cubic-bezier(0.3333, 0, 0.6667, 1)' },
  ]);
  // A drag that would carry a speed into the flat side cannot be met: the keyframe is not joined, and said.
  const tied = { ...flat, keys: flat.keys.map((k) => (k.id === 'b' ? { ...k, tie: true } : k)) };
  const unjoined: string[] = [];
  const dragged = apply(tied, setSegment('opacity', ordered(tied), 1, [0.3, 0.2, 0.6, 0.7], 'in', false, unjoined));
  assert.deepEqual(unjoined, ['b']);
  assert.equal(dragged.keys[2]!.ease, flat.keys[2]!.ease);
  // Joining it brings the other side to rest at the keyframe.
  const joined = apply(flat, joinKey('opacity', ordered(flat), 'b', true));
  assert.equal(joined.keys[1]!.tie, true);
  assert.equal(bezierOf(joined.keys[1]!.ease)![3], 1);
  // A steep speed into a gentle neighbour: the neighbour's height would pass 4, so its influence shortens.
  const seg = segmentInto(ordered(three()), 2)!;
  const carried = carrySpeed(seg, [0.6, 0.2, 0.7, 0.9], 'out', 5000)!;
  assert.ok(carried[0] < 0.6 && Math.abs(carried[1]) <= 4, `${carried}`);
  assert.ok(Math.abs((carried[1] / carried[0]) * (seg.dv / seg.dt) - 5000) <= (5e-5 * Math.abs(seg.dv / seg.dt)) / carried[0] + 1e-6);
});

test('a keyframe past the length keeps its time when only its value moves; a shift is bounded only the way it was asked', () => {
  const past = [{ id: 'a', t: 0, v: 0, ease: 'linear' }, { id: 'z', t: 3, v: 1, ease: 'linear' }];
  assert.deepEqual(moveKeys('o', past, new Set(['z']), 0, 0.5, 1 / 24, 2.4), [{ row: 'o', key: 'z', t: 3, v: 1.5 }]);
  assert.equal(moveKeys('o', past, new Set(['z']), 0.1, 0, 1 / 24, 2.4)[0]!.t, 3, 'not pushed back when moved on');
  assert.ok(moveKeys('o', past, new Set(['z']), -0.5, 0, 1 / 24, 2.4)[0]!.t < 3, 'moved back when asked');
});

test('keyframes stepped a frame at a time stay on their frames, however often: what a stored time is rounded by never adds up', () => {
  for (const fps of [23.976, 24, 25, 30, 60]) {
    const on = (...frames: number[]): Track => track(frames.map((f, i) => ({ id: 'abc'[i]!, t: stored(f / fps), v: i, ease: 'linear' })));
    let t = on(16, 17, 40);
    for (let i = 0; i < 300; i++) t = apply(t, moveKeys('opacity', ordered(t), new Set(['a', 'b', 'c']), 1 / fps, 0, 1 / fps, 60));
    assert.deepEqual(t, on(316, 317, 340), `${fps} frames a second`);
  }
  // One between two frames keeps its place between them, one that is not moved in time its time, and a length holds as written.
  const step = (t: number, dt: number, length = 3): number => moveKeys('o', [{ id: 'a', t, v: 0, ease: 'linear' }], new Set(['a']), dt, 1, 1 / 24, length)[0]!.t;
  assert.ok(Math.abs(step(20.5 / 24, 1 / 24) - 21.5 / 24) < 1e-12);
  assert.equal(step(0.666671, 0), 0.666671);
  assert.equal(step(7 / 24, 5, 0.33333), 0.33333);
});

test('the frame a keyframe stops at beside a neighbour on its left, and times on frames rounded (not cut)', () => {
  const t = three();
  const left = moveKeys('opacity', ordered(t), new Set(['b']), -5, 0, 1 / 24, 3);
  assert.ok(Math.abs(left[0]!.t - (0 + 1 / 24)) < 1e-12, `${left[0]!.t}`);
  assert.equal(onFrame(1.6 / 24, 24), 2 / 24);
  assert.equal(onFrame(1.4 / 24, 24), 1 / 24);
});

test('⌥ breaks the keyframe the dragged handle belongs to: the leaving handle breaks the keyframe before', () => {
  const t = track([
    { id: 'a', t: 0, v: 0, ease: 'linear', tie: true },
    { id: 'b', t: 1, v: 100, ease: 'cubic-bezier(0.3, 0.2, 0.6, 0.9)', tie: true },
  ]);
  const moves = setSegment('opacity', ordered(t), 1, [0.4, 0.3, 0.6, 0.9], 'out', true);
  const after = apply(t, moves);
  assert.equal(after.keys[0]!.tie, undefined, 'a broken');
  assert.equal(after.keys[1]!.tie, true, 'b kept');
});

test('the speed graph with hold and steps: 0 inside them, their jumps left out of the range', () => {
  const keys: Key[] = [
    { id: 'a', t: 0.2, v: 0, ease: 'linear' },
    { id: 'b', t: 0.7, v: 100, ease: 'cubic-bezier(0.2, 0.1, 0.8, 0.6)' },
    { id: 'c', t: 1.5, v: 40, ease: 'spring(0.6, 0.3)' },
    { id: 'd', t: 2, v: 60, ease: 'steps(4)' },
    { id: 'e', t: 2.3, v: 10, ease: 'hold' },
  ];
  const r = rangeOf(keys, 'speed');
  let most = 0;
  for (let i = 0; i <= 2000; i++) most = Math.max(most, Math.abs(speedAt({ id: 'o', keys }, 0.2 + i * 0.00105)));
  assert.ok(r.high <= most * 1.05 + 1 && r.low >= -most * 1.05 - 1, `[${r.low}, ${r.high}] against speeds up to ${most}`);
  assert.ok(r.high > 100, 'the curve’s own speeds are in it');
});

test('a value is written to the finer of its step’s decimals and four significant digits of the room, with no cap', () => {
  const track01 = (top: number) => [{ id: 'x', t: 0, v: 0, ease: 'linear' }, { id: 'y', t: 1, v: top, ease: 'linear' }];
  // 0 to 0.001: the step is 0.00001 and four digits of the room are 0.000001.
  const tiny = valueRounder(track01(0.001));
  assert.equal(tiny(0.00051234567), 0.000512);
  assert.notEqual(tiny(0.0005 + 0.00001), 0.0005, 'one step up is kept');
  assert.equal(valueRounder(track01(1))(0.123456), 0.123);
  assert.equal(valueRounder(track01(100))(88.01895987206642), 88);
  assert.equal(valueRounder(track01(100))(88.06), 88.1);
  assert.equal(valueRounder(track01(1e6))(123456.789), 123457);
  assert.equal(valueRounder([], [0, 100])(55.55555), 55.6);
});

test('a spelling the model cannot follow is never rewritten by a join: the keyframe reads as not joined', () => {
  for (const other of ['steps(2, start)', 'cubic-bezier(1.5, 0, 0, 1)', 'not an easing']) {
    const t = track([
      { id: 'a', t: 0, v: 0, ease: 'linear' },
      { id: 'b', t: 1, v: 100, ease: 'cubic-bezier(0.3, 0.2, 0.6, 0.9)', tie: true },
      { id: 'c', t: 2, v: 40, ease: other },
    ]);
    const unjoined: string[] = [];
    const after = apply(t, setSegment('opacity', ordered(t), 1, [0.3, 0.2, 0.5, 0.7], 'in', false, unjoined));
    assert.equal(after.keys[2]!.ease, other, other);
    assert.deepEqual(unjoined, ['b'], other);
  }
});

test('a speed that needs a short influence (between a ten-thousandth and a hundredth) is still met', () => {
  const seg = segmentInto(ordered(three()), 2)!;
  const rate = seg.dv / seg.dt;
  // The share the height of 4 allows: 4 × rate ÷ speed = 0.005.
  const speed = (4 * rate) / 0.005;
  const carried = carrySpeed(seg, [0.3333, 0.2, 0.7, 0.9], 'out', speed)!;
  assert.ok(carried !== null && carried[0] < 0.01 && carried[0] >= 0.0001, `${carried}`);
  assert.ok(Math.abs((carried[1] / carried[0]) * rate - speed) <= (5e-5 * Math.abs(rate)) / carried[0] + 1e-6);
});

test('the speed graph never reads across a cut: a curve through points with a cut keeps its range to its real speeds', () => {
  const keys: Key[] = [
    { id: 'a', t: 0, v: 0, ease: 'linear' },
    { id: 'b', t: 1, v: 100, ease: 'curve(0.3, 0, 0.42, 0.12, 0.5, 0.3, 0.5, 0.3, 0.5, 0.7, 0.5, 0.7, 0.58, 0.88, 0.7, 1)' },
  ];
  const r = rangeOf(keys, 'speed');
  let most = 0;
  for (let i = 0; i <= 4000; i++) {
    const t = i / 4000;
    if (Math.abs(t - 0.5) < 2e-4) continue;
    most = Math.max(most, Math.abs(speedAt({ id: 'o', keys }, t)));
  }
  assert.ok(r.high <= most * 1.05 + 1, `${r.high} against speeds up to ${most}`);
});
