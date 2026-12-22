// What a stagger pad draws and stores: the bars where the time model starts the pieces, ticks that read at four hundred
// pieces, the pace a pulled bar gives (through the hand, or as near as it can come), and a stagger as text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easeAt } from '../time/ease.ts';
import { feltOf } from '../time/felt.ts';
import { PRESETS } from '../time/presets.ts';
import { springOf } from '../time/spring.ts';
import { staggerRanks, staggerStarts, type Stagger } from '../time/stagger.ts';
import type { Ease } from '../time/types.ts';
import { across, barsOf, eachOf, ORDERS, otherSeed, pieceNear, pullOf, readStagger, startAt, ticksOf, walkOf } from './stagger-draw.ts';

const EASES = [...PRESETS.map((p) => p.ease), 'cubic-bezier(0.3333, 0.3333, 0.6667, 0.6667)', 'cubic-bezier(0.4, 0, 0.6, 1)', 'smooth'];
const SHARES = [0.1, 0.25, 0.5, 0.75, 0.9];
/** As many places in the order, evenly apart, without its first and its last piece. */
const placesOf = (count: number): number[] => Array.from({ length: count }, (_, i) => (i + 1) / (count + 1));
/** Where a pull ends for a target every hundredth of the spread. */
const reachOf = (pace: string, share: number): { to: number; at: number }[] => {
  const pull = pullOf(pace, share);
  return Array.from({ length: 101 }, (_, i) => ({ to: i / 100, at: startAt(pull(i / 100), share) }));
};

test('a bar dragged so that its piece starts at 0.3 of the spread, halfway through the order: the pace is 0.3 there', () => {
  for (const pace of ['linear', 'in', 'cubic-bezier(0.9, 0.1, 0.8, 0.4)']) {
    const next = pullOf(pace, 0.5)(0.3);
    assert.ok(Math.abs(easeAt(next, 0.5) - 0.3) <= 0.001, `${pace} became ${next}`);
  }
  // A pace that quickens keeps its balance down to a straight line, half the spread halfway, and goes on to the other side.
  for (const pace of ['out', 'cubic-bezier(0.16, 1, 0.3, 1)', 'cubic-bezier(0.3, 0.36, 0.6, 0.7)']) {
    const pull = pullOf(pace, 0.5);
    assert.ok(Math.abs(easeAt(pull(0.5), 0.1) - 0.1) <= 0.003, `${pace} on its way is ${pull(0.5)}`);
    assert.ok(Math.abs(easeAt(pull(0.3), 0.5) - 0.3) <= 0.001, `${pace} became ${pull(0.3)}`);
  }
});

test('every easing, wherever the piece stands in the order: the pace runs through the hand to a thousandth, or stays at the nearest it can be', () => {
  let met = 0;
  for (const pace of EASES)
    for (const share of SHARES) {
      // Hold and steps stand where no bend of theirs does: their own place is not one of the reach.
      const reads = reachOf(pace, share).filter((r) => r.to !== startAt(pace, share));
      const [low, high] = [Math.min(...reads.map((r) => r.at)), Math.max(...reads.map((r) => r.at))];
      if (high - low < 0.02) continue;
      for (const { to, at } of reads) {
        if (to > low + 0.002 && to < high - 0.002) {
          met += 1;
          assert.ok(Math.abs(at - to) <= 0.001, `${pace} at ${share}, sent to ${to}, is at ${at}`);
        } else assert.ok(Math.abs(at - to) <= Math.max(low - to, to - high) + 0.003, `${pace} at ${share}, sent to ${to}, is at ${at}; it reaches ${low} to ${high}`);
      }
    }
  assert.ok(met > 7000, `only ${met} were within reach`);
});

test('the pace follows the hand with no leap: a hundredth of the spread more never moves the piece more than two', () => {
  for (const pace of EASES)
    for (const share of SHARES) {
      const reads = reachOf(pace, share);
      // Hold and steps have no curve of their own: their first move gives them one, which cannot be a small step.
      const allowed = pace === 'hold' || pace.startsWith('steps') ? 0.6 : 0.02;
      for (let i = 1; i < reads.length; i++) {
        const step = Math.abs(reads[i]!.at - reads[i - 1]!.at);
        assert.ok(step <= allowed, `${pace} at ${share} leaps ${step} as the hand goes to ${reads[i]!.to}`);
      }
    }
});

/** The most any of nineteen pieces moves as one is pulled a hundredth of the spread farther, from the first start to the last. */
function mostMoved(pace: Ease, share: number): number {
  const pull = pullOf(pace, share);
  const paces = Array.from({ length: 101 }, (_, i) => pull(i / 100));
  const starts = paces.map((now) => placesOf(19).map((place) => startAt(now, place)));
  return Math.max(...starts.slice(1).flatMap((now, i) => now.map((v, k) => Math.abs(v - starts[i]![k]!))));
}

test('nor does the pace leap: a hundredth of the spread moves no other piece more than a quarter, also of a bouncy spring', () => {
  for (const pace of EASES) {
    // Hold and steps leap once, at their first move: into a curve.
    if (pace === 'hold' || pace.startsWith('steps')) continue;
    for (const share of placesOf(9)) {
      const most = mostMoved(pace, share);
      assert.ok(most <= 0.25, `${pace}: the piece at ${share} pulled a hundredth moves another by ${most}`);
    }
  }
});

test('a pace near the straight line goes through it to the other side as smoothly: its own shape has faded by then', () => {
  for (const [pace, share] of [['cubic-bezier(0.2, 0.15, 0.53, 0.57)', 0.5], ['cubic-bezier(0.17, 0.06, 0.47, 0.55)', 0.5], ['cubic-bezier(0.42, 0.34, 0.8, 0.86)', 0.7]] as const) {
    const most = mostMoved(pace, share);
    assert.ok(most <= 0.02, `${pace}: the piece at ${share} pulled a hundredth moves another by ${most}`);
  }
});

test('a pace that winds up starts its pieces with the first, and a pull begins from there, not from below it', () => {
  const pace = 'cubic-bezier(0.36, 0, 0.66, -0.56)';
  assert.ok(easeAt(pace, 0.3) < -0.02);
  assert.equal(startAt(pace, 0.3), 0);
  const next = pullOf(pace, 0.3)(0.1);
  assert.ok(Math.abs(startAt(next, 0.3) - 0.1) <= 0.001, next);
  assert.ok(Math.abs(startAt(walkOf(pace, 0.3, 0.05)(1), 0.3) - 0.05) <= 0.001, 'nor by the keys');
});

test('where the piece already stands the pace is what it was, to the letter', () => {
  for (const pace of EASES) for (const share of [0, ...SHARES, 1]) assert.equal(pullOf(pace, share)(startAt(pace, share)), pace);
});

test('the first and the last to start cannot be moved by the pace, nor the middle one of a pace even at both ends: they hold still', () => {
  for (const pace of ['linear', 'in', 'cubic-bezier(0.16, 1, 0.3, 1)', 'spring(0.6, 0.3)'])
    for (const share of [0, 1]) for (const to of [0, 0.3, 0.8, 1]) assert.equal(pullOf(pace, share)(to), pace, `${pace} at ${share}`);
  for (const to of [0.1, 0.5, 0.9]) assert.equal(pullOf('in-out', 0.5)(to), 'in-out');
});

test('a straight pace has no side: it bends to the one the piece is pulled to', () => {
  for (const share of [0.3, 0.5, 0.7])
    for (const by of [-0.15, 0.15]) {
      const next = pullOf('linear', share)(share + by);
      assert.ok(Math.abs(startAt(next, share) - (share + by)) <= 0.001, `${share} by ${by}: ${next}`);
      // Earlier is a pace whose first starts are close together (slow at first); later, the other way round.
      assert.ok(by < 0 ? easeAt(next, 0.15) < 0.15 : easeAt(next, 0.15) > 0.15, next);
    }
});

test('a spring stays a spring of the felt length it had: a piece pulled later or earlier changes its bounce', () => {
  const pace = 'spring(0.6, 0.3)';
  const share = 0.2;
  const here = startAt(pace, share);
  const was = springOf(pace)!;
  for (const by of [-0.1, 0.1]) {
    const next = pullOf(pace, share)(here + by);
    const is = springOf(next)!;
    assert.ok(Math.abs(startAt(next, share) - (here + by)) <= 0.001, next);
    assert.ok(Math.abs(feltOf(is) - feltOf(was)) <= 0.001, `${feltOf(is)} is not ${feltOf(was)}`);
    assert.notEqual(is.bounce, was.bounce);
  }
});

test('walked by the keys: as many steps back give the pace it had, also past where the pace can follow', () => {
  const pace = 'cubic-bezier(0.7, 0.1, 0.6, 0.9)';
  const walk = walkOf(pace, 0.4, 0.02);
  const there = [1, 1, 1].map((by) => walk(by));
  assert.equal(new Set(there).size, 3);
  there.forEach((ease, i) => assert.ok(Math.abs(startAt(ease, 0.4) - (startAt(pace, 0.4) + 0.02 * (i + 1))) <= 0.001, ease));
  [-1, -1].forEach((by, i) => assert.equal(walk(by), there[1 - i]));
  assert.equal(walk(-1), pace);
  // Far past the end of its reach, then one step back: it moves at once, from where it stands.
  const far = walkOf(pace, 0.4, 0.02);
  let end = pace;
  for (let i = 0; i < 80; i++) end = far(1);
  const back = far(-1);
  assert.ok(startAt(end, 0.4) - startAt(back, 0.4) > 0.015, `${end}, then ${back}`);
});

test('the bars stand where the model starts the pieces, over the time to the last start and what a piece takes', () => {
  const stagger: Stagger = { gap: 0.05, order: 'middle', pace: 'out' };
  const bars = barsOf(stagger, 12, 0.4);
  assert.deepEqual(bars.starts, staggerStarts(stagger, 12));
  assert.ok(Math.abs(bars.spread - 0.25) < 1e-12 && Math.abs(bars.total - 0.65) < 1e-12, `${bars.spread}, ${bars.total}`);
  assert.equal(across(bars.total, bars), '100%');
  assert.equal(across(0.325, bars), '50%');
  // A spring's pace starts some pieces after the spread's end: they are drawn too.
  const past = barsOf({ gap: 0.05, order: 'forward', pace: 'spring(0.6, 0.6)' }, 12, 0.4);
  assert.ok(past.total > past.spread + 0.4 && Math.max(...past.starts) + 0.4 === past.total);
  assert.equal(eachOf(undefined), 0.6);
  assert.equal(eachOf(-1), 0.6);
  assert.equal(eachOf(0), 0);
  // No gap and pieces that take no time: still a width to stand on.
  assert.equal(barsOf({ gap: 0, order: 'forward', pace: 'linear' }, 3, 0).total, 1);
});

test('ticks: 41 pieces are 41 ticks, 400 stand clear of one another in each layer and are denser where more start', () => {
  const xs = (d: string): number[] => [...d.matchAll(/M([\d.]+) 0V12/g)].map((m) => Number(m[1]));
  const few = ticksOf(barsOf({ gap: 0.02, order: 'random', pace: 'linear', seed: 4 }, 41, 0.4), 300, 12).map(xs);
  assert.deepEqual(few.map((l) => l.length), [41, 0, 0, 0]);
  const slowing = barsOf({ gap: 0.004, order: 'forward', pace: 'in' }, 400, 0.4);
  const layers = ticksOf(slowing, 300, 12).map(xs);
  for (const layer of layers) layer.slice(1).forEach((x, i) => assert.ok(x - layer[i]! >= 0.99, `${layer[i]} and ${x} lie over one another`));
  const width = (slowing.spread / slowing.total) * 300;
  for (const x of layers.flat()) assert.ok(x >= 0.5 && x <= width + 0.51, `${x} is past the last start at ${width}`);
  const drawn = (from: number, to: number): number => layers.flat().filter((x) => x >= from * width && x < to * width).length;
  assert.ok(drawn(0, 0.25) > 2 * drawn(0.75, 1), `${drawn(0, 0.25)} at the start, ${drawn(0.75, 1)} at the end`);
});

test('the piece that starts nearest a moment; of several that start together the first', () => {
  const bars = barsOf({ gap: 0.1, order: 'middle', pace: 'linear' }, 5, 0.6);
  assert.equal(pieceNear(bars, 0), 2);
  assert.equal(pieceNear(bars, 0.09), 1);
  assert.equal(pieceNear(bars, 9), 0);
});

test('another random order: never the one there is, for any count of pieces that has two', () => {
  for (const count of [2, 3, 12, 400])
    for (let i = 0; i < 40; i++) {
      const now: Stagger = { gap: 0.04, order: 'random', pace: 'linear', seed: i };
      const seed = otherSeed(now, count);
      assert.ok(Number.isInteger(seed) && seed >= 0);
      assert.notDeepEqual(staggerRanks(count, 'random', seed), staggerRanks(count, 'random', i));
    }
  // One piece has one order: a seed all the same, and no search without end.
  assert.ok(Number.isInteger(otherSeed({ gap: 0, order: 'random', pace: 'linear' }, 1)));
});

test('a stagger read from text: one written by JSON, or an easing alone, which is a pace for the one there is', () => {
  const now: Stagger = { gap: 0.04, order: 'ends', pace: 'linear', seed: 7 };
  for (const order of ORDERS) {
    const whole: Stagger = { gap: 0.02, order, pace: 'spring(0.6, 0.3)', seed: 12, most: 0.5 };
    assert.deepEqual(readStagger(JSON.stringify(whole), now), whole);
  }
  assert.deepEqual(readStagger('{"gap":0.1,"order":"ends","pace":"cubic-bezier(.2,0,0,1)","name":"mine"}', now), { gap: 0.1, order: 'ends', pace: 'cubic-bezier(0.2, 0, 0, 1)' });
  assert.deepEqual(readStagger('out', now), { ...now, pace: 'out' });
  for (const text of ['', 'none', '12', 'null', '{}', '[1]', '{"gap":0.1,"order":"ends"}', '{"gap":-1,"order":"ends","pace":"in"}', '{"gap":0.1,"order":"sideways","pace":"in"}', '{"gap":"0.1","order":"ends","pace":"in"}', '{"gap":0.1,"order":"ends","pace":4}'])
    assert.equal(readStagger(text, now), null, text);
});
