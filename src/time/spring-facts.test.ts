// The spring's shape against two writings of its own, and what is said of a spring against the shape itself: how far
// past its place, when, and from when on it is within 2%.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feltShare, springFacts } from './felt.ts';
import { springShape } from './spring.ts';

const BOUNCES = [0, 0.1, 0.15, 0.2, 0.3, 0.45, 0.6, 0.9] as const;

/** The spring written another way: its decay solved by Newton's steps on the logarithm of the bound, the swing as one
 *  cosine with an amplitude and a phase, what is missing at the end laid in as the square. */
function written(bounce: number): { decay: number; turn: number; at: (q: number) => number } {
  const damping = 1 - bounce;
  const cap = damping === 1 ? Infinity : 1 / Math.sqrt(1 - damping ** 2);
  let u = 9;
  for (let n = 0; n < 50; n++) {
    const capped = 1 + u > cap;
    const miss = u - Math.log(1000) - (capped ? Math.log(cap) : Math.log1p(u));
    u -= miss / (capped ? 1 : 1 - 1 / (1 + u));
  }
  const turn = damping === 1 ? 0 : Math.sqrt((u / damping) ** 2 - u ** 2);
  const free = (q: number): number => {
    if (turn === 0) return 1 - Math.exp(-u * q) * (1 + u * q);
    const phase = Math.atan2(u, turn);
    return 1 - (Math.exp(-u * q) * Math.cos(turn * q - phase)) / Math.cos(phase);
  };
  const missing = 1 - free(1);
  return { decay: u, turn, at: (q) => free(q) + missing * q ** 2 };
}

test('the shape is the closed form written another way, at 1,001 places, within 1e-12; 0 at 0, exactly 1 at 1', () => {
  for (const bounce of BOUNCES) {
    const { at } = written(bounce);
    assert.equal(springShape(bounce, 0), 0);
    assert.equal(springShape(bounce, 1), 1);
    for (let i = 0; i <= 1000; i++) {
      const miss = Math.abs(springShape(bounce, i / 1000) - at(i / 1000));
      assert.ok(miss <= 1e-12, `bounce ${bounce} at ${i / 1000}: off by ${miss}`);
    }
  }
});

test('the shape is a mass on a damped spring let go, integrated in steps of 1e-5 (fourth order), within 1e-9', () => {
  for (const bounce of BOUNCES) {
    const { decay, turn } = written(bounce);
    const stiffness = decay ** 2 + turn ** 2;
    const push = (x: number, v: number): number => stiffness * (1 - x) - 2 * decay * v;
    const h = 1e-5;
    const free: number[] = [0];
    let x = 0;
    let v = 0;
    for (let step = 1; step <= 100_000; step++) {
      const a1 = push(x, v);
      const v2 = v + (h / 2) * a1;
      const a2 = push(x + (h / 2) * v, v2);
      const v3 = v + (h / 2) * a2;
      const a3 = push(x + (h / 2) * v2, v3);
      const v4 = v + h * a3;
      const a4 = push(x + h * v3, v4);
      x += (h / 6) * (v + 2 * v2 + 2 * v3 + v4);
      v += (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
      if (step % 1000 === 0) free.push(x);
    }
    const missing = 1 - free[100]!;
    free.forEach((value, i) => {
      const miss = Math.abs(springShape(bounce, i / 100) - (value + missing * (i / 100) ** 2));
      assert.ok(miss <= 1e-9, `bounce ${bounce} at ${i / 100}: off by ${miss}`);
    });
  }
});

test('how far past its place, when, and from when within 2%: what 100,001 reads of the closed form find', () => {
  for (const bounce of BOUNCES) {
    const { at } = written(bounce);
    let top = 0;
    let when = 1;
    let away = 0;
    for (let i = 0; i <= 100_000; i++) {
      const beyond = at(i / 100_000) - 1;
      if (beyond > top + 1e-15) {
        top = beyond;
        when = i / 100_000;
      }
      if (Math.abs(beyond) > 0.02) away = i / 100_000;
    }
    const facts = springFacts(bounce);
    assert.ok(facts.past >= top - 1e-12 && facts.past - top < 1e-7, `bounce ${bounce}: past ${facts.past}, read ${top}`);
    assert.ok(Math.abs(facts.peakAt - when) <= 1e-5, `bounce ${bounce}: farthest at ${facts.peakAt}, read ${when}`);
    assert.ok(facts.within2 >= away && facts.within2 - away <= 1e-5 + 1e-9, `bounce ${bounce}: within 2% from ${facts.within2}, read ${away}`);
    assert.equal(facts.feltShare, feltShare(bounce));
  }
});

test('the facts as they are printed: a spring of no bounce is within 2% at 63% of its time and never goes past', () => {
  const printed = BOUNCES.map((bounce) => {
    const { past, peakAt, within2, feltShare: felt } = springFacts(bounce);
    return [bounce, (past * 100).toFixed(1), (peakAt * 100).toFixed(0), (within2 * 100).toFixed(0), (felt * 100).toFixed(0)].join(' ');
  });
  // bounce, % past, when it is farthest, from when within 2%, how long it feels (the last three in % of its time).
  assert.deepEqual(printed, ['0 0.0 100 63 68', '0.1 0.1 83 55 73', '0.15 0.6 67 47 71', '0.2 1.5 56 41 68', '0.3 4.6 43 58 61', '0.45 12.6 29 45 49', '0.6 25.4 20 48 36', '0.9 72.9 5 55 9']);
});

test('at every bounce the shape goes no further than it is said to, and is within 2% from when it is said to be', () => {
  for (let b = 0; b <= 90; b++) {
    const { past, peakAt, within2 } = springFacts(b / 100);
    assert.ok(past >= 0 && peakAt > 0 && peakAt <= 1 && within2 > 0 && within2 < 1, String(b));
    assert.ok(Math.abs(springShape(b / 100, peakAt) - 1 - past) < 1e-12 || past === 0, String(b));
    for (let i = 0; i <= 500; i++) {
      const beyond = springShape(b / 100, i / 500) - 1;
      assert.ok(beyond <= past + 1e-9, `bounce ${b / 100} goes ${beyond} past at ${i / 500}, said ${past}`);
      if (i / 500 >= within2) assert.ok(Math.abs(beyond) <= 0.02 + 1e-12, `bounce ${b / 100} is ${beyond} away at ${i / 500}`);
    }
  }
});

test('a spring that never goes past its place is farthest at its very end: past 0 at 1, exactly', () => {
  for (const bounce of [0, 0.01, 0.03, 0.06]) {
    const { past, peakAt } = springFacts(bounce);
    assert.deepEqual([past, peakAt], [0, 1], String(bounce));
  }
});

test('a bounce outside its limits is held to them, and one that is no number is none', () => {
  assert.deepEqual(springFacts(5), springFacts(0.9));
  assert.deepEqual(springFacts(-1), springFacts(0));
  assert.deepEqual(springFacts(NaN), springFacts(0));
});
