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
