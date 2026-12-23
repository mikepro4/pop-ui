// For the tests of what a piece waits for only (named *.test-helper.ts, so a published build leaves it out): a clock of
// the file's own, by which the store waits and counts, and the needs and the kinds the tests tell it of.
import './dom.test-helper.ts';
import { after, before, mock } from 'node:test';
import type { Need, Readiness, ReadinessSnapshot } from './readiness-store.ts';

let at = 5000;

/**
 * Installs the file's clock: performance.now() and setTimeout go on only as a test says. One clock for the whole file, and
 * it never goes back: a timer that one test leaves waiting would, cleared under the next one's clock, take away another.
 */
export function useLoadClock(): void {
  const real = performance.now.bind(performance);
  before(() => {
    mock.timers.enable({ apis: ['setTimeout'] });
    performance.now = () => at;
  });
  after(() => {
    mock.timers.reset();
    performance.now = real;
  });
}

/** The moment on the file's clock, in milliseconds. */
export const moment = (): number => at;

/** Time passing, a millisecond at a time: the clock, and the timers by it. */
export function pass(ms: number): void {
  for (let i = 0; i < ms; i += 1) {
    at += 1;
    mock.timers.tick(1);
  }
}

/** The clock alone goes on, as on a machine whose timers are late. */
export function late(ms: number): void {
  at += ms;
}

/** The timers alone go on, a hair before the clock, as a browser's may. */
export const early = (ms: number): void => mock.timers.tick(ms);

/** A need, on its way when nothing else is said. */
export const need = (id: string, more: Partial<Need> = {}): Need => ({ id, name: `${id}.jpg`, kind: 'picture', state: 'loading', ...more });

/** Three kinds, as a list is given them. */
export const KINDS: Record<string, { name: string; plural: string }> = {
  font: { name: 'Font', plural: 'Fonts' },
  picture: { name: 'Picture', plural: 'Pictures' },
  sound: { name: 'Sound', plural: 'Sounds' },
};

/** What a listener is told, each with the moment it was told at. */
export function heard(store: Readiness): { at: number; now: ReadinessSnapshot }[] {
  const told: { at: number; now: ReadinessSnapshot }[] = [];
  const from = at;
  store.subscribe((now) => void told.push({ at: at - from, now }));
  return told;
}
