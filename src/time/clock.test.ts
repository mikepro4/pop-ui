import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { createClock } from './index.ts';

// Time is the file's own: the clock plays by a 16 ms timer here (Node has no frames) and reads performance.now(), and
// the test moves both on together, a millisecond at a time, so how far it plays in a wait is what the wait says,
// however busy the machine is.
let at = 1000;
const realNow = performance.now;
before(() => {
  performance.now = () => at;
  mock.timers.enable({ apis: ['setTimeout'] });
});
after(() => {
  mock.timers.reset();
  performance.now = realNow;
});
async function wait(ms: number): Promise<void> {
  for (let i = 0; i < ms; i += 1) {
    at += 1;
    mock.timers.tick(1);
  }
}

test('runs in Node with no DOM: plays by a timer, tells every frame, pauses on a frame', async () => {
  assert.equal(typeof (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame, 'undefined');
  const clock = createClock({ length: 10, fps: 24 });
  const seen: number[] = [];
  const stops: [number, string][] = [];
  clock.listen((t) => seen.push(t));
  clock.onStop((t, why) => stops.push([t, why]));
  assert.equal(clock.playing, false);
  clock.play();
  assert.equal(clock.playing, true);
  await wait(120);
  clock.pause();
  assert.equal(clock.playing, false);
  assert.ok(seen.length >= 3, `${seen.length} frames`);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i]! >= seen[i - 1]! - 1 / 24);
  // Paused on a frame of 24 a second, and told so.
  const at = clock.now();
  assert.ok(Math.abs(at * 24 - Math.round(at * 24)) < 1e-9);
  assert.deepEqual(stops, [[at, 'pause']]);
});

test('a seek is told once; the end without loop stops by itself; with loop it goes round', async () => {
  const clock = createClock({ length: 0.05, rate: 1 });
  const seen: number[] = [];
  const stops: [number, string][] = [];
  const off = clock.listen((t) => seen.push(t));
  clock.onStop((t, why) => stops.push([t, why]));
  clock.seek(0.02);
  assert.deepEqual(seen, [0.02]);
  clock.seek(9);
  assert.equal(clock.now(), 0.05);
  clock.play();
  // Played from its end, it begins again.
  await wait(150);
  assert.equal(clock.playing, false);
  assert.deepEqual(stops, [[0.05, 'end']]);
  off();
  const looping = createClock({ length: 0.03, loop: true });
  let most = 0;
  let wrapped = false;
  let last = 0;
  looping.listen((t) => {
    most = Math.max(most, t);
    if (t < last) wrapped = true;
    last = t;
  });
  looping.play();
  await wait(150);
  assert.equal(looping.playing, true);
  looping.pause();
  assert.ok(wrapped && most <= 0.03, `${wrapped} ${most}`);
});

test('the rate scales time; a negative rate plays backwards to the start', async () => {
  const clock = createClock({ length: 10, at: 5, rate: 4 });
  clock.play();
  await wait(100);
  clock.pause();
  assert.ok(clock.now() > 5.2, String(clock.now()));
  const back = createClock({ length: 10, at: 0.05, rate: -1 });
  const stops: string[] = [];
  back.onStop((t, why) => stops.push(`${t} ${why}`));
  back.play();
  await wait(150);
  assert.deepEqual(stops, ['0 end']);
});

test('an fps that is not a positive finite number means no frames: a pause keeps the exact moment', async () => {
  for (const fps of [Infinity, Number.NaN, 0, -24]) {
    const clock = createClock({ length: 10, fps, at: 1 });
    clock.play();
    await wait(30);
    clock.pause();
    assert.ok(Number.isFinite(clock.now()) && clock.now() > 1, `${fps}: ${clock.now()}`);
  }
});

/** The moments told while `ms` pass. */
async function told(clock: ReturnType<typeof createClock>, ms: number): Promise<number[]> {
  const seen: number[] = [];
  const off = clock.listen((t) => seen.push(t));
  await wait(ms);
  off();
  return seen;
}
const close = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;

test('a range goes round in place of the length, and never drifts from the wall however often it has', async () => {
  const clock = createClock({ length: 10, loop: true, range: { from: 0.4, to: 2.6 }, at: 0.4 });
  const begun = at;
  clock.play();
  let round = 0;
  for (let i = 0; i < 40; i += 1) {
    const seen = await told(clock, 500);
    assert.ok(seen.every((t) => t >= 0.4 && t < 2.6), 'never outside it, and never its end: that is where it began');
    // Told at the last tick, which the wait's end may be a few milliseconds past.
    const since = (Math.floor((at - begun) / 16) * 16) / 1000;
    assert.ok(close(clock.now(), 0.4 + (since % 2.2)) || close(Math.abs(clock.now() - (0.4 + (since % 2.2))), 2.2), `after ${since} s it stands at ${clock.now()}`);
    round = Math.floor(since / 2.2);
  }
  assert.equal(round, 9);
  clock.pause();
});

test('a range of one frame, for ten thousand rounds: still in it, and still on the wall', async () => {
  const one = 1 / 24;
  const clock = createClock({ length: 10, loop: true, fps: 24, range: { from: 1, to: 1 + one }, at: 1 });
  const begun = at;
  clock.play();
  const seen = await told(clock, 420_000);
  assert.ok(seen.every((t) => t >= 1 && t < 1 + one));
  const since = (Math.floor((at - begun) / 16) * 16) / 1000;
  assert.ok(Math.abs(((((clock.now() - 1 - since) / one) % 1) + 1.5) % 1 - 0.5) < 1e-6, 'its phase is the wall’s after ten thousand rounds');
  clock.pause();
  assert.equal(clock.now(), 1, 'paused on its one frame');
});

test('a frame that comes late, on the very seam: the range’s start, never its end', async () => {
  const clock = createClock({ length: 10, loop: true, range: { from: 0.1, to: 0.5 }, at: 0.1 });
  clock.play();
  // Nothing is drawn for over a second, and the next frame falls three whole rounds after the first: in floating point
  // 1.3 less two rounds is 0.5 to the last bit, which is where the third begins.
  at += 1184;
  await wait(16);
  assert.ok(close(clock.now(), 0.1), `it stands at ${clock.now()}`);
  clock.pause();
});

test('a rate changed between two frames loses nothing of the time since the last', async () => {
  const clock = createClock({ length: 10, fps: Infinity });
  clock.play();
  await wait(160);
  at += 10;
  clock.setRate(3);
  await wait(16);
  clock.pause();
  // 170 ms at one and, by the frame after, 16 at three.
  assert.ok(close(clock.now(), 0.17 + 0.048), String(clock.now()));
});

test('a run begun before a range plays into it; one begun at its end or past it, or sent there, begins at its start', async () => {
  const clock = createClock({ length: 4, loop: true, range: { from: 1, to: 2 } });
  clock.play();
  let seen = await told(clock, 1600);
  assert.ok(seen[0]! < 0.1 && seen.some((t) => t > 0.5 && t < 1) && seen.some((t) => t > 1.5), 'it plays up to it from 0');
  seen = await told(clock, 1000);
  assert.ok(seen.every((t) => t >= 1 && t < 2), 'and then round in it');
  clock.seek(3);
  assert.equal(clock.now(), 3, 'a seek is told where it was sent');
  seen = await told(clock, 100);
  assert.ok(seen[0]! >= 1 && seen[0]! < 1.05, 'and goes on from the range’s start');
  clock.pause();
  for (const from of [2, 3.5]) {
    clock.seek(from);
    clock.play();
    seen = await told(clock, 100);
    assert.ok(seen[0]! >= 1 && seen[0]! < 1.05, `begun at ${from}`);
    clock.pause();
  }
});

test('backwards a range goes round the other way', async () => {
  const clock = createClock({ length: 4, loop: true, rate: -1, range: { from: 1, to: 2 }, at: 3 });
  clock.play();
  let seen = await told(clock, 1500);
  assert.ok(seen[0]! > 2.9 && Math.min(...seen) > 1.4);
  seen = await told(clock, 1000);
  assert.ok(seen.every((t) => t >= 1 && t < 2) && seen.some((t) => t > 1.9), 'from its start to its end again');
  clock.pause();
  clock.seek(0.5);
  clock.play();
  seen = await told(clock, 100);
  assert.ok(seen[0]! > 1.95 && seen[0]! <= 2, 'begun before its start it begins at its end');
  // Turned about while it plays: forwards from where it stands.
  clock.setRate(1);
  seen = await told(clock, 100);
  assert.ok(seen.every((t) => t >= 1 && t < 2));
  clock.pause();
});

test('without loop a range is only kept: the length plays to its end; with it, set, moved and taken away while playing', async () => {
  const clock = createClock({ length: 1, fps: 10, range: { from: 0.2, to: 0.4 }, at: 0.3 });
  let ends = 0;
  clock.onStop((_t, why) => void (ends += Number(why === 'end')));
  clock.play();
  await wait(80);
  clock.pause();
  assert.equal(clock.now(), 0.4, 'its end is a frame like any other');
  clock.play();
  let seen = await told(clock, 248);
  assert.ok(seen[0]! > 0.4 && seen.some((t) => t > 0.6), 'and playing goes on past it');
  clock.setLoop(true);
  seen = await told(clock, 300);
  assert.ok(seen[0]! < 0.22 && seen.every((t) => t >= 0.2 && t < 0.4), 'past it as loop came on: into it from its start');
  clock.setRange({ from: 0.9, to: 0.6 });
  seen = await told(clock, 1200);
  assert.ok(seen.some((t) => t > 0.4 && t < 0.6) && seen.every((t) => t < 0.9), 'its ends in either order; before it, it plays up to it');
  clock.setRange({ from: 0.1, to: 0.35 });
  seen = await told(clock, 100);
  assert.ok(seen[0]! >= 0.1 && seen[0]! < 0.12, 'moved to before where it plays: from its start');
  clock.setRange({ from: 0.5, to: Infinity });
  seen = await told(clock, 1600);
  assert.ok(seen.some((t) => t > 0.95) && seen.slice(40).every((t) => t >= 0.5), 'an end at Infinity is the length’s own');
  clock.setRange(null);
  seen = await told(clock, 1200);
  assert.ok(seen.some((t) => t > 0.95) && seen.some((t) => t < 0.1), 'the whole length goes round again');
  assert.equal(ends, 0);
  for (const nothing of [{ from: 0.5, to: 0.5 }, { from: NaN, to: 1 }, { from: 3, to: 9 }]) {
    clock.setRange(nothing);
    seen = await told(clock, 1200);
    assert.ok(seen.some((t) => t > 0.95) && seen.some((t) => t < 0.1), 'a range with nothing of the length in it is none');
  }
  clock.pause();
});

test('a range set at every move of a hand while it plays, and loop turned off and on, lose nothing of the time between two frames', async () => {
  const clock = createClock({ length: 10, fps: Infinity, loop: true, range: { from: 0, to: 9 } });
  clock.play();
  for (let i = 0; i < 60; i += 1) {
    await wait(9);
    clock.setRange({ from: 0, to: 9 - i / 60 });
    await wait(7);
  }
  for (let i = 0; i < 60; i += 1) {
    await wait(9);
    clock.setLoop(i % 2 === 1);
    await wait(7);
  }
  await wait(16);
  clock.pause();
  assert.ok(Math.abs(clock.now() - 120 * 0.016 - 0.016) < 0.017, `${clock.now()} of ${120 * 0.016}`);
});
