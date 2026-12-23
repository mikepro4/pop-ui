import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beatsIn, nearestBeat, offBeat, type Tempo } from './beats.ts';

const near = (a: number, b: number, most = 1e-9): boolean => Math.abs(a - b) <= most;
/** A stream of numbers in [0, 1) that is the same on every machine. */
function numbers(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

test('the beats in a span: every beat with its number, bars of any length, both ends in it', () => {
  assert.deepEqual(beatsIn(0, 2, { bpm: 120 }), [
    { t: 0, n: 1, bar: true },
    { t: 0.5, n: 2, bar: false },
    { t: 1, n: 3, bar: false },
    { t: 1.5, n: 4, bar: false },
    { t: 2, n: 5, bar: true },
  ]);
  const threes = beatsIn(0, 4, { bpm: 128, first: 0.12, perBar: 3 });
  assert.deepEqual(threes.filter((b) => b.bar).map((b) => b.n), [1, 4, 7], 'bars of three open on beats 1, 4 and 7');
  assert.equal(threes[0]!.t, 0.12, 'none before the first beat that is not there');
  for (let perBar = 2; perBar <= 12; perBar += 1) assert.deepEqual(beatsIn(0, 24, { bpm: 60, perBar }).filter((b) => b.bar).map((b) => b.t), Array.from({ length: Math.floor(24 / perBar) + 1 }, (_, i) => i * perBar), `bars of ${perBar}`);
});

test('the first beat before nought and after it: the beats go on either way, and their numbers with them', () => {
  // A scene cut into a film: its own nought falls after the film's first beat.
  const late: Tempo = { bpm: 120, first: -3.25 };
  const inside = beatsIn(0, 1, late);
  assert.deepEqual(inside.map((b) => b.t), [0.25, 0.75]);
  assert.deepEqual(inside.map((b) => b.n), [8, 9], 'the film’s own numbers');
  assert.deepEqual(inside.map((b) => b.bar), [false, true]);
  // And one that begins before the music does: beats before the first are 0, -1 …, a bar's first still every fourth.
  const early = beatsIn(-2.5, 0.5, { bpm: 120 });
  assert.deepEqual(early.map((b) => b.n), [-4, -3, -2, -1, 0, 1, 2]);
  assert.deepEqual(early.filter((b) => b.bar).map((b) => b.n), [-3, 1]);
  assert.ok(early.every((b) => !Object.is(b.t, -0)));
});

test('a moment within a millionth of a second of either end of the span is in it, one farther off is not', () => {
  assert.equal(beatsIn(0, 2 - 9e-7, { bpm: 120 }).length, 5);
  assert.equal(beatsIn(0, 2 - 2e-6, { bpm: 120 }).length, 4);
  assert.equal(beatsIn(9e-7, 1, { bpm: 120 }).length, 3);
  assert.equal(beatsIn(2e-6, 1, { bpm: 120 }).length, 2);
  // Thirds of a second add up to no whole one in floating point: the last is there all the same.
  assert.equal(beatsIn(0, 10, { bpm: 180 }).length, 31);
});

test('from 20 to 300 a minute a film’s last beat stands as exactly as its first', () => {
  for (const bpm of [20, 47.5, 90, 128, 174, 300]) {
    const beats = beatsIn(0, 600, { bpm, first: 0.12 });
    assert.equal(beats.length, Math.floor(((600 - 0.12) * bpm) / 60 + 1e-6) + 1, `${bpm} a minute`);
    const last = beats[beats.length - 1]!;
    assert.equal(last.t, 0.12 + ((last.n - 1) * 60) / bpm, 'reckoned from its number, never added up');
  }
});

test('the nearest beat is never farther than half a beat, and there is no nearer one: ten thousand moments', () => {
  const next = numbers(20261222);
  for (let i = 0; i < 10_000; i += 1) {
    const tempo: Tempo = { bpm: 20 + next() * 280, first: (next() - 0.5) * 8 };
    const t = (next() - 0.2) * 900;
    const beat = nearestBeat(t, tempo);
    const half = 30 / tempo.bpm;
    assert.ok(Math.abs(t - beat) <= half + 1e-9, `${t} at ${tempo.bpm}`);
    const k = ((beat - tempo.first!) * tempo.bpm) / 60;
    assert.ok(near(k, Math.round(k), 1e-6), 'it is a beat');
  }
  assert.ok(!Object.is(nearestBeat(-0.1, { bpm: 60 }), -0));
});

test('off the beat in whole frames, after it and before it; half a frame either way is on it, at every rate', () => {
  const tempo: Tempo = { bpm: 128, first: 0.12 };
  const beat = 0.12 + 7 * 0.46875;
  assert.equal(offBeat(beat, tempo, 24), 0);
  assert.equal(offBeat(beat + 0.05, tempo, 24), 1);
  assert.equal(offBeat(beat - 0.05, tempo, 24), -1);
  assert.equal(offBeat(beat + 2 / 24, tempo, 24), 2);
  assert.equal(offBeat(beat - 2 / 24, tempo, 24), -2);
  assert.ok(Object.is(offBeat(beat - 0.001, tempo, 24), 0), 'on it is 0, never minus 0');
  // The frame nearest a beat is on it at every rate (at 128 a minute, 24 frames a second and the first beat on 0 every
  // other beat falls exactly between two frames: both are on it), and the second frame after it is not.
  for (const fps of [23.976, 24, 25, 29.97, 30, 50, 59.94, 60, 120])
    for (const bpm of [20, 72.5, 128, 300]) {
      const at: Tempo = { bpm };
      for (const b of beatsIn(0, 40, at)) {
        const frame = Math.round(b.t * fps);
        assert.equal(offBeat(frame / fps, at, fps), 0, `beat ${b.n} at ${bpm} a minute, ${fps} frames a second`);
        assert.notEqual(offBeat((frame + 2) / fps, at, fps), 0);
      }
    }
});

test('a beat’s own frame, kept to a millionth of a second as a marker, a key or a cut is, is on the beat: every whole tempo, every rate', () => {
  const kept = (t: number): number => Math.round(t * 1e6) / 1e6;
  for (const fps of [23.976, 24000 / 1001, 24, 25, 29.97, 30000 / 1001, 30, 50, 59.94, 60000 / 1001, 60, 120]) {
    const wrong: string[] = [];
    let moments = 0;
    for (let bpm = 20; bpm <= 300; bpm += 1)
      for (const b of beatsIn(0, 60, { bpm })) {
        const t = kept(Math.round(b.t * fps) / fps);
        moments += 1;
        if (offBeat(t, { bpm }, fps) !== 0) wrong.push(`beat ${b.n} at ${bpm} a minute, kept as ${t}`);
        // The next frame, farther from it, is off it to its own side; but halfway between two frames both are on it.
        const side = t < b.t ? -1 : 1;
        if (Math.abs(t - b.t) * fps < 0.499 && offBeat(t + side / fps, { bpm }, fps) !== side) wrong.push(`the frame ${side} from beat ${b.n} at ${bpm} a minute`);
      }
    assert.equal(moments, 45_241);
    assert.deepEqual([wrong.length, wrong[0]], [0, undefined], `${fps} frames a second`);
  }
  // At 80 a minute the second beat is at 0.75 s, exactly between two frames of 30 a second: both are on it, however kept.
  assert.deepEqual([0.7, 0.733333, 0.766667, 0.8].map((t) => offBeat(t, { bpm: 80 }, 30)), [-1, 0, 0, 1]);
});

test('a tempo that is no tempo has no beats: no list, no moment, and nothing that never ends', () => {
  for (const bpm of [0, -120, NaN, Infinity]) {
    assert.deepEqual(beatsIn(0, 10, { bpm }), []);
    assert.ok(Number.isNaN(nearestBeat(1, { bpm })));
  }
  for (const first of [NaN, Infinity, -Infinity]) assert.deepEqual(beatsIn(0, 10, { bpm: 120, first }), []);
  assert.deepEqual(beatsIn(0, Infinity, { bpm: 120 }), []);
  assert.deepEqual(beatsIn(2, 1, { bpm: 120 }), []);
  assert.deepEqual(beatsIn(0, 2, { bpm: 120, perBar: 0 }).filter((b) => b.bar).map((b) => b.n), [1, 5], 'a bar of no beats is read as four');
  assert.deepEqual(beatsIn(0, 4, { bpm: 120, perBar: 2.8 }).filter((b) => b.bar).map((b) => b.n), [1, 4, 7], 'and one of a part of a beat to the nearest whole');
});
