// A spring by its feel: the felt length and back, and the limits of the settling time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feltOf, feltShare, springByFeel } from './felt.ts';
import { decayOf } from './spring.ts';

test('springByFeel then feltOf gives the felt length back within 1e-4 × the felt share', () => {
  for (const bounce of [0, 0.1, 0.3, 0.6, 0.9]) {
    for (const felt of [0.1, 0.4, 1.2]) {
      const spring = springByFeel(felt, bounce);
      // A felt length that would need more than 10 s (or less than 0.05) to settle is held there instead.
      if (spring.duration === 10 || spring.duration === 0.05) continue;
      assert.ok(Math.abs(feltOf(spring) - felt) <= 1e-4 * feltShare(bounce) + 1e-12, `${felt} at ${bounce}: ${feltOf(spring)}`);
    }
  }
});

test('the settling time is held to 0.05 and 10 seconds, four decimals', () => {
  assert.equal(springByFeel(0.0001, 0.3).duration, 0.05);
  assert.equal(springByFeel(1000, 0.3).duration, 10);
  const d = springByFeel(0.4, 0.3).duration;
  assert.equal(d, Math.round(d * 10000) / 10000);
});

test('a spring of bounce 0 feels shorter than it takes to settle', () => {
  assert.ok(feltShare(0) < 1 && feltShare(0) > 0.5);
});

test('the felt share pinned: 2π × (1 − bounce) ÷ the decay rate that brings the spring within 0.001 by its time', () => {
  // For bounce 0 the decay rate u solves e^(−u)(1 + u) = 0.001: 9.2334134765, worked out here by halving.
  let lo = 0;
  let hi = 60;
  for (let i = 0; i < 200; i++) {
    const u = (lo + hi) / 2;
    if (Math.exp(-u) * (1 + u) > 0.001) lo = u;
    else hi = u;
  }
  assert.ok(Math.abs(feltShare(0) - (2 * Math.PI) / hi) < 1e-12);
  for (const [bounce, share] of [[0, 0.680483477], [0.3, 0.6071190141], [0.6, 0.3592992945], [0.9, 0.0908923024]] as const)
    assert.ok(Math.abs(feltShare(bounce) - share) < 1e-9, `${bounce}: ${feltShare(bounce)}`);
  assert.ok(Math.abs(feltOf({ duration: 0.6, bounce: 0.3 }) - 0.3642714084) < 1e-9);
});

test('numbers that are not usable: a felt length of +Infinity is the longest spring, NaN, 0 or less the shortest; a bounce held to 0 to 0.9 (NaN is 0)', () => {
  assert.deepEqual(springByFeel(Infinity, 0.3), { duration: 10, bounce: 0.3 });
  for (const felt of [NaN, 0, -1, -Infinity]) assert.deepEqual(springByFeel(felt, 0.3), { duration: 0.05, bounce: 0.3 }, String(felt));
  assert.equal(springByFeel(0.4, NaN).bounce, 0);
  assert.equal(springByFeel(0.4, 5).bounce, 0.9);
  assert.equal(decayOf(NaN), decayOf(0));
  assert.equal(decayOf(-1), decayOf(0));
  assert.equal(decayOf(2), decayOf(0.9));
  assert.equal(feltOf({ duration: NaN, bounce: 0.3 }), 0.05 * feltShare(0.3));
});
