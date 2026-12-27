// For the tests of the lists whose rows are carried (named *.test-helper.ts, so a published build leaves it out): their
// rows laid out one under another in the order they stand on the page, which the small DOM does not do, and animations
// that play nothing, remember what they were asked, and end when they are told to.
import { dom } from './dom.test-helper.ts';
import { act } from 'react';

type Run = {
  on: HTMLElement;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
  live: boolean;
  /** How much of its way it has gone, from 0 to 1. */
  gone: number;
  effect: { getComputedTiming(): { progress: number | null } };
  onfinish: (() => void) | null;
  cancel(): void;
};

export type Settled = {
  /** What is on its way: each row by its id (a heading by its words), and how far from its place it begins, in px. */
  going(): Record<string, number>;
  /** What fades, by its words: "in" or "out", after how long and in how long. */
  fades(): Record<string, string>;
  /** Those drawn as held still. */
  held(): string[];
  /** Where each that is on its way takes its presses, in px from its place. */
  pressed(): Record<string, number>;
  /** For how much of its way each does so, from 0 to 1. */
  passing(): Record<string, number>;
  /** They are nearly there: that is over. */
  near(): void;
  /** Which row a press at this height of the list is of, as a browser answers: the last of the page of those that take one
   *  there. A row on its way takes it where pressed() says, or where it is seen if the page drew nothing that takes it. */
  hit(y: number): string | null;
  /** Everything asked for since the test began, but for what keeps the presses of a row in its place (its ::after). */
  runs: Run[];
  /** Their time is over. */
  finish(): void;
  /** What --pu-duration-fast says where the lists stand (0 where less motion is asked for), and, for the lists whose rows are
   *  seen to go and to come, --pu-duration-open and --pu-duration-close. */
  takes(fast: number, open?: number, close?: number): void;
  stop(): void;
};

/** What a pointer is over, as a browser answers: of `rows`, the one whose box holds the point. Gives back its end. */
export function underPointer(rows: string): () => void {
  const doc = dom.document as unknown as { elementFromPoint?: unknown };
  const had = Object.getOwnPropertyDescriptor(doc, 'elementFromPoint');
  doc.elementFromPoint = (_x: number, y: number) =>
    [...dom.document.querySelectorAll(rows)].find((row) => {
      const box = row.getBoundingClientRect();
      return y >= box.top && y < box.bottom;
    }) ?? null;
  return () => (had ? Object.defineProperty(doc, 'elementFromPoint', had) : void delete doc.elementFromPoint);
}

const nameOf = (row: HTMLElement): string => row.dataset.id ?? row.textContent ?? '';

/** `rows`: what stands one under another; `tall`: how tall each is, or null where the test lays them out itself. A row that
 *  says where it stands (`style.top`) is there. */
export function watchSettling(rows: string, tall: number | null = 28): Settled {
  const proto = dom.HTMLElement.prototype as unknown as Record<string, unknown>;
  const had = ['offsetTop', 'animate'].map((name) => [name, Object.getOwnPropertyDescriptor(proto, name)] as const);
  const runs: Run[] = [];
  const presses: Run[] = [];
  if (tall !== null) {
    Object.defineProperty(proto, 'offsetTop', {
      configurable: true,
      get(this: HTMLElement) {
        const at = [...dom.document.querySelectorAll(rows)].indexOf(this);
        return at < 0 ? 0 : this.style.top ? parseFloat(this.style.top) : at * tall;
      },
    });
  }
  proto.animate = function (this: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions): Run {
    const one: Run = {
      on: this,
      frames,
      options,
      live: true,
      gone: 0,
      effect: { getComputedTiming: () => ({ progress: one.live ? one.gone : null }) },
      onfinish: null,
      cancel: () => void (one.live = false),
    };
    (options.pseudoElement === '::after' ? presses : runs).push(one);
    return one;
  };
  // Said of every element: this DOM hands no token down.
  const sheet = dom.document.head.appendChild(dom.document.createElement('style'));
  const takes = (fast: number, open = 0, close = 0): void => void (sheet.textContent = `* { --pu-duration-fast: ${fast}ms; --pu-duration-open: ${open}ms; --pu-duration-close: ${close}ms }`);
  takes(140);
  const live = (): Run[] => runs.filter((run) => run.live);
  const moves = ({ frames }: Run): boolean => frames[0]!.transform !== undefined;
  const from = ({ frames }: Run): number => parseFloat(/translateY\((.*)px\)/.exec(String(frames[0]!.transform))![1]!);
  // One that goes as a row does, in the same time and at the same pace, takes the way off it.
  const against = (run: Run): Run[] => presses.filter(({ on, live, options }) => live && run.on.contains(on) && options.duration === run.options.duration && options.easing === run.options.easing);
  const pressed = (): Record<string, number> => Object.fromEntries(live().filter(moves).map((run) => [nameOf(run.on), against(run).reduce((sum, one) => sum + from(one), from(run))]));
  return {
    runs,
    going: () => Object.fromEntries(live().filter(moves).map((run) => [nameOf(run.on), from(run)])),
    fades: () => Object.fromEntries(live().filter((run) => !moves(run)).map(({ on, frames, options }) => [on.textContent, `${frames.at(-1)!.opacity === 0 && frames.length > 1 ? 'out' : 'in'}, after ${options.delay ?? 0}, in ${String(options.duration)}`])),
    held: () => [...dom.document.querySelectorAll<HTMLElement>('[data-settling="held"]')].map(nameOf),
    pressed,
    passing: () => Object.fromEntries(live().filter(moves).map((run) => [nameOf(run.on), against(run).reduce((sum, { options }) => sum + (options.iterations ?? 1), 0)])),
    near: () => act(() => presses.filter((one) => one.live).forEach((one) => {
      one.live = false;
      one.onfinish?.();
    })),
    hit: (y) => {
      const off = pressed();
      const there = [...dom.document.querySelectorAll<HTMLElement>(rows)].filter((row) => {
        const top = row.offsetTop + (off[nameOf(row)] ?? 0);
        return !row.closest('[inert]') && y >= top && y < top + (tall ?? row.offsetHeight);
      });
      return there.length ? nameOf(there.at(-1)!) : null;
    },
    finish: () => act(() => live().forEach((run) => {
      run.live = false;
      run.onfinish?.();
    })),
    takes,
    stop: () => {
      sheet.remove();
      for (const [name, own] of had) {
        if (own) Object.defineProperty(proto, name, own);
        else delete proto[name];
      }
    },
  };
}
