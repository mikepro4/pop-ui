// For tests only (named *.test-helper.ts, so a published build leaves it out): the test file's own clock. Every
// animation frame is 16 ms of it, however late the machine runs the frame, and `wait` moves it by the time waited, so a
// speed worked out from frames and performance.now() is the same on an idle machine and a busy one.
import { dom } from './dom.test-helper.ts';
import { after, before } from 'node:test';
import { act } from 'react';

export const FRAME_MS = 16;
let clockAt = 1000;
const queued = new Map<number, FrameRequestCallback>();
let next = 1;

/** One frame: the clock moves 16 ms and what asked for a frame runs. Alone, for a test that reads the page within it. */
export function runFrame(): void {
  clockAt += FRAME_MS;
  const due = [...queued.values()];
  queued.clear();
  for (const fn of due) fn(clockAt);
}

/** The frames of `ms`, one by one, on the file's clock alone. */
export function runFrames(ms: number): void {
  for (let at = 0; at < ms; at += FRAME_MS) runFrame();
}

const real = { raf: dom.requestAnimationFrame, caf: dom.cancelAnimationFrame, now: performance.now.bind(performance) };

/** Installs the file's clock before its tests and takes it away after them. Frames run only when a test asks. */
export function useTestClock(): void {
  before(() => {
    dom.requestAnimationFrame = (fn: FrameRequestCallback) => {
      const id = next++;
      queued.set(id, fn);
      return id;
    };
    dom.cancelAnimationFrame = (id: number) => {
      queued.delete(id);
    };
    performance.now = () => clockAt;
  });
  after(() => {
    dom.requestAnimationFrame = real.raf;
    dom.cancelAnimationFrame = real.caf;
    performance.now = real.now;
  });
}

/** One frame of the file's clock, inside act. */
export async function frame(): Promise<void> {
  await act(async () => runFrame());
}

/** Time passing: the frames of `ms` run one by one on the file's clock, and real time passes for the timers. */
export async function wait(ms: number): Promise<void> {
  const frames = Math.floor(ms / FRAME_MS);
  for (let i = 0; i < frames; i += 1) await act(async () => runFrame());
  clockAt += ms - frames * FRAME_MS;
  await act(async () => {
    await new Promise((done) => setTimeout(done, ms));
  });
}
