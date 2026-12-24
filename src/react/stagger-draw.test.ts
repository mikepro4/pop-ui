// What a stagger pad draws and stores: the bars where the time model starts the pieces, ticks that read at four hundred
// pieces, the pace a pulled bar gives (through the hand, or as near as it can come), and a stagger as text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easeAt, spell } from '../time/ease.ts';
import { feel } from '../time/feel.ts';
import { feltOf } from '../time/felt.ts';
import { PRESETS } from '../time/presets.ts';
import { springOf } from '../time/spring.ts';
import { staggerRanks, staggerStarts, type Stagger } from '../time/stagger.ts';
import type { Ease } from '../time/types.ts';
import { pullOf as pullPublic, type StaggerPull } from '../draft/index.ts';
import { bendStart, bent, FADE_PX, STRENGTH_PX } from './ease-bend.ts';
import { readerOf } from './ease-draw.ts';
import { across, barsOf, eachOf, ORDERS, otherSeed, pieceNear, pullOf, readStagger, startAt, ticksOf, walkOf } from './stagger-draw.ts';

const EASES = [...PRESETS.map((p) => p.ease), 'cubic-bezier(0.3333, 0.3333, 0.6667, 0.6667)', 'cubic-bezier(0.4, 0, 0.6, 1)', 'smooth'];
const SHARES = [0.1, 0.25, 0.5, 0.75, 0.9];
/** As many places in the order, evenly apart, without its first and its last piece. */
const placesOf = (count: number): number[] => Array.from({ length: count }, (_, i) => (i + 1) / (count + 1));
/** A piece pulled from where it stands, a hundredth of the spread at a time, later (1) to past the last start or earlier
 *  (-1) to the first: where each sends it, the pace that gives, and where that starts it. */
function pulled(pace: Ease, share: number, way: 1 | -1): { to: number; next: Ease; at: number }[] {
  const here = startAt(pace, share);
  const pull = pullOf(pace, share);
  const room = way > 0 ? Math.max(1, here) + 0.1 - here : here;
  return Array.from({ length: Math.floor(room * 100) }, (_, i) => {
    const to = here + (way * (i + 1)) / 100;
    const next = pull(to);
    return { to, next, at: startAt(next, share) };
  });
}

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

test('every easing, wherever the piece stands: pulled from there it starts where the hand is to a thousandth, or as near as it can, and never goes the other way', () => {
  let met = 0;
  let still = 0;
  for (const pace of EASES)
    for (const share of SHARES)
      for (const way of [1, -1] as const) {
        const here = startAt(pace, share);
        const reads = pulled(pace, share, way);
        // One that cannot go that way at all leaves the pace what it was, to the letter.
        for (const { to, next, at } of reads) assert.ok(next === pace || (at - here) * way > 0, `${pace} at ${share}, which is at ${here}: sent to ${to} it goes to ${at} by ${next}`);
        const moves = reads.filter((r) => r.next !== pace);
        if (moves.length < reads.length) {
          assert.equal(moves.length, 0, `${pace} at ${share} stays for a while, then goes`);
          still += 1;
          continue;
        }
        const [low, high] = [Math.min(...moves.map((r) => r.at)), Math.max(...moves.map((r) => r.at))];
        for (const { to, at } of moves) {
          if (to > low + 0.002 && to < high - 0.002) {
            met += 1;
            assert.ok(Math.abs(at - to) <= 0.001, `${pace} at ${share}, sent to ${to}, is at ${at}`);
          } else assert.ok(Math.abs(at - to) <= Math.max(low - to, to - high) + 0.003, `${pace} at ${share}, sent to ${to}, is at ${at}; it reaches ${low} to ${high}`);
        }
      }
  assert.ok(met > 7000, `only ${met} were within reach`);
  assert.ok(still > 50 && still < 200, `${still} pieces cannot go one way`);
});

/** What has no one bend of its own, or passes a place many times: its pace becomes another at the first move of some of
 *  its bars. A hold, steps, a curve of several pieces (a bounce), a spring of half a bounce or more, and a pace that winds
 *  up, which holds its first pieces at the first start and has to stop winding to let one go. */
const leaps = (pace: Ease): boolean => /^(hold|steps|curve)/.test(pace) || (springOf(pace)?.bounce ?? 0) >= 0.5 || easeAt(pace, 0.1) < 0;
const NINETEEN = placesOf(19);
const startsOf = (pace: Ease): number[] => NINETEEN.map((place) => startAt(pace, place));
const farthest = (a: readonly number[], b: readonly number[]): number => Math.max(...a.map((v, k) => Math.abs(v - b[k]!)));

test('the first move of a bar: a thousandth of the spread moves no other piece more than seven hundredths, but where the pace has to become another at once', () => {
  const most = new Map<Ease, number>();
  for (const pace of EASES)
    for (const share of placesOf(9)) {
      const [pull, here, was] = [pullOf(pace, share), startAt(pace, share), startsOf(pace)];
      for (const to of [here + 0.001, here - 0.001]) if (to >= 0) most.set(pace, Math.max(most.get(pace) ?? 0, farthest(was, startsOf(pull(to)))));
    }
  for (const [pace, by] of most) {
    if (leaps(pace)) assert.ok(by > 0.1, `${pace} is said to leap, and moves others by ${by}`);
    else assert.ok(by <= 0.07, `${pace}: a thousandth moves another by ${by}`);
  }
  assert.equal([...most.keys()].filter(leaps).length, 12);
});

test('after it the piece goes with the hand: a hundredth of the spread more moves it no more than two, and no other more than a quarter, also of a bouncy spring', () => {
  for (const pace of EASES)
    for (const share of placesOf(9))
      for (const way of [1, -1] as const) {
        let last = leaps(pace) ? null : { at: startAt(pace, share), starts: startsOf(pace) };
        for (const { to, next, at } of pulled(pace, share, way)) {
          const starts = startsOf(next);
          if (last) {
            assert.ok(Math.abs(at - last.at) <= 0.02, `${pace} at ${share} leaps from ${last.at} to ${at} as the hand goes to ${to}`);
            const by = farthest(last.starts, starts);
            assert.ok(by <= 0.25, `${pace}: the piece at ${share} pulled to ${to} moves another by ${by}`);
          }
          last = { at, starts };
        }
      }
});

/** A piece pulled from the first start to the last, a hundredth of the spread at a time: where it begins and ends, and the
 *  most any of nineteen pieces moves for one of them. */
function through(pace: Ease, share: number): { from: number; to: number; most: number } {
  const pull = pullOf(pace, share);
  const paces = Array.from({ length: 101 }, (_, i) => pull(i / 100));
  const starts = paces.map(startsOf);
  return { from: startAt(paces[0]!, share), to: startAt(paces[100]!, share), most: Math.max(...starts.slice(1).map((now, i) => farthest(now, starts[i]!))) };
}

test('a pace near the straight line goes through it to the other side, as far as a straight one and as smoothly: its own shape has faded by then', () => {
  for (const [pace, share] of [['cubic-bezier(0.2, 0.15, 0.53, 0.57)', 0.5], ['cubic-bezier(0.17, 0.06, 0.47, 0.55)', 0.5], ['cubic-bezier(0.42, 0.34, 0.8, 0.86)', 0.7]] as const) {
    const [its, even] = [through(pace, share), through('linear', share)];
    assert.ok(Math.abs(its.from - even.from) <= 0.001 && Math.abs(its.to - even.to) <= 0.001, `${pace}: the piece at ${share} goes from ${its.from} to ${its.to}, a straight pace's from ${even.from} to ${even.to}`);
    assert.ok(its.most <= even.most + 0.01, `${pace}: the piece at ${share} pulled a hundredth moves another by ${its.most}, a straight pace's by ${even.most}`);
  }
  // Where its own balance takes a piece along it keeps its shape, and nothing lurches.
  for (const pace of ['cubic-bezier(0.42, 0.34, 0.8, 0.86)', 'cubic-bezier(0.3581, 0.3115, 0.6745, 0.628)'])
    for (const share of placesOf(10))
      for (const way of [1, -1] as const) {
        if (reachOf(pace, share, way)!.far < 0.03) continue;
        const by = farthest(startsOf(pace), startsOf(pullOf(pace, share)(startAt(pace, share) + way * 0.001)));
        assert.ok(by <= 0.01, `${pace}: the piece at ${share}, moved a thousandth, moves another by ${by}`);
      }
});

test('an even pace: every bar goes with the hand both ways, also the second and the last but one, with up to fifty pieces', () => {
  let met = 0;
  for (const count of [3, 4, 5, 7, 8, 11, 12, 16, 22, 23, 29, 40, 41, 50])
    for (let i = 1; i < count - 1; i++)
      for (const way of [1, -1] as const) {
        const share = i / (count - 1);
        // Halfway to where the strongest pace of that side starts it.
        const to = (share + easeAt(spell(feel(way, 1)), share)) / 2;
        const at = startAt(pullOf('linear', share)(to), share);
        assert.ok(Math.abs(at - to) <= 0.001, `the piece ${i + 1} of ${count}, sent from ${share} to ${to}, is at ${at}`);
        met += 1;
      }
  assert.equal(met, 486);
});

/** Where the strengths of a pace take a piece, later (1) or earlier (-1): the farthest, and how far it goes the other way
 *  before; the better of the two ways, by a hundred reads of each. Null for a pace without strengths of its own. */
function reachOf(pace: Ease, share: number, way: 1 | -1): { far: number; drift: number } | null {
  const [read, here] = [readerOf(), startAt(pace, share)];
  const start = bendStart(read, pace);
  if (start.kind !== 'curve') return null;
  const [now, past] = [start.strength, FADE_PX / STRENGTH_PX];
  const ends = [Math.min(0, now - past), Math.max(1, now + past)].map((end) => {
    let [far, drift] = [0, 0];
    for (let i = 1; i <= 100; i++) {
      const by = (Math.max(0, read(bent(start, 0, ((now - end) * i * STRENGTH_PX) / 100), share)) - here) * way;
      if (far < 0.01) drift = Math.max(drift, -by);
      far = Math.max(far, by);
    }
    return { far, drift };
  });
  return ends.sort((a, b) => b.far - a.far)[0]!;
}

test('a pace that one bar has bent already: the next bar goes with the hand too, wherever its strengths take it, and starts no other with a leap', () => {
  let met = 0;
  for (const first of ['linear', 'in', 'out', 'in-out'] as const)
    for (const [bar, by] of [[1, 0.12], [2, -0.06], [4, 0.1], [5, -0.15], [8, -0.1], [9, 0.04]] as const) {
      const pace = pullOf(first, bar / 11)(Math.max(0, startAt(first, bar / 11) + by));
      for (const count of [6, 13, 24])
        for (let i = 1; i < count - 1; i++)
          for (const way of [1, -1] as const) {
            const share = i / (count - 1);
            const can = reachOf(pace, share, way);
            if (!can || can.far < 0.03 || can.drift > 0.002) continue;
            const here = startAt(pace, share);
            const pull = pullOf(pace, share);
            const to = here + (way * Math.min(0.1, can.far)) / 2;
            const at = startAt(pull(to), share);
            assert.ok(Math.abs(at - to) <= 0.002, `${pace}: the piece ${i + 1} of ${count}, sent from ${here} to ${to}, is at ${at}; it could go ${can.far}`);
            const others = farthest(startsOf(pace), startsOf(pull(here + way * 0.001)));
            assert.ok(others <= 0.07, `${pace}: the piece ${i + 1} of ${count}, moved a thousandth, moves another by ${others}`);
            met += 1;
          }
    }
  assert.ok(met > 1000, `only ${met} were within reach`);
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
  // Nor one with less than a fiftieth of the spread to go: the second of sixty has that much later, and not earlier.
  assert.equal(pullOf('linear', 1 / 59)(0), 'linear');
  assert.notEqual(pullOf('linear', 1 / 59)(0.1), 'linear');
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

test('walked by the keys in small steps to the end of what the pace can do, and long past it: the first step back moves it by a whole one', () => {
  const pace = 'cubic-bezier(0.7, 0.1, 0.6, 0.9)';
  for (const unit of [0.004, 0.006]) {
    const walk = walkOf(pace, 0.4, unit);
    let end = pace;
    for (let i = 0; i < 200; i++) end = walk(1);
    const by = startAt(end, 0.4) - startAt(walk(-1), 0.4);
    assert.ok(Math.abs(by - unit) <= 0.001, `a step of ${unit} back moves it by ${by}`);
  }
});

test('walked by the keys to the first start: held there it goes no farther, and as many steps back as took it there give the pace it had', () => {
  for (const held of [0, 6]) {
    const walk = walkOf('linear', 0.1, 0.03);
    // 0.07, 0.04, 0.01, and the last of them from there to nothing.
    const there = [-1, -1, -1, -1].map((by) => walk(by));
    assert.ok(Math.abs(startAt(there[2]!, 0.1) - 0.01) <= 0.001 && startAt(there[3]!, 0.1) <= 0.001, there.join(', '));
    for (let i = 0; i < held; i++) assert.equal(walk(-1), there[3]);
    [2, 1, 0].forEach((i) => assert.equal(walk(1), there[i], `after ${held} more`));
    assert.equal(walk(1), 'linear');
  }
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

test('a stagger read from text: one written by JSON, its gap held to half a second, or an easing alone, which is a pace for the one there is', () => {
  const now: Stagger = { gap: 0.04, order: 'ends', pace: 'linear', seed: 7 };
  for (const order of ORDERS) {
    const whole: Stagger = { gap: 0.02, order, pace: 'spring(0.6, 0.3)', seed: 12, most: 0.5 };
    assert.deepEqual(readStagger(JSON.stringify(whole), now), whole);
  }
  assert.deepEqual(readStagger('{"gap":0.1,"order":"ends","pace":"cubic-bezier(.2,0,0,1)","name":"mine"}', now), { gap: 0.1, order: 'ends', pace: 'cubic-bezier(0.2, 0, 0, 1)' });
  assert.deepEqual(readStagger('out', now), { ...now, pace: 'out' });
  // Its gap is one the pad's own control could have set, however long the text says it is.
  for (const [gap, kept] of [[0, 0], [0.5, 0.5], [0.51, 0.5], [1e9, 0.5]]) assert.equal(readStagger(JSON.stringify({ gap, order: 'ends', pace: 'in' }), now)?.gap, kept);
  for (const text of ['', 'none', '12', 'null', '{}', '[1]', '{"gap":0.1,"order":"ends"}', '{"gap":-1,"order":"ends","pace":"in"}', '{"gap":0.1,"order":"sideways","pace":"in"}', '{"gap":"0.1","order":"ends","pace":"in"}', '{"gap":0.1,"order":"ends","pace":4}'])
    assert.equal(readStagger(text, now), null, text);
});

test('a start pulled by an application that draws its own: its share from the ranks, and the piece starts where it was sent', () => {
  const stagger: Stagger = { gap: 0.05, order: 'middle', pace: 'out' };
  const count = 9;
  const ranks = staggerRanks(count, stagger.order);
  const [least, most] = [Math.min(...ranks), Math.max(...ranks)];
  const spread = stagger.gap * (most - least);
  for (const piece of [1, 2, 6]) {
    const pull: StaggerPull = pullPublic(stagger.pace, (ranks[piece]! - least) / (most - least));
    const start = staggerStarts(stagger, count)[piece]!;
    assert.equal(pull(start / spread), stagger.pace, 'where it stands, the pace is what it was');
    for (const by of [-0.02, 0.01]) {
      const next = staggerStarts({ ...stagger, pace: pull((start + by) / spread) }, count)[piece]!;
      assert.ok(Math.abs(next - start - by) < 0.0005, `piece ${piece} sent ${by} went ${next - start}`);
    }
  }
});
