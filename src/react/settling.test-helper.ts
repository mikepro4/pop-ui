// For the tests of the lists whose rows are carried (named *.test-helper.ts, so a published build leaves it out): their
// rows laid out one under another in the order they stand on the page, which the small DOM does not do, and animations
// that play nothing, remember what they were asked, and end when they are told to.
import { dom } from './dom.test-helper.ts';
import { act } from 'react';

type Run = { on: HTMLElement; frames: Keyframe[]; options: KeyframeAnimationOptions; live: boolean; onfinish: (() => void) | null; cancel(): void };

export type Settled = {
  /** What is on its way: each row by its id (a heading by its words), and how far from its place it begins, in px. */
  going(): Record<string, number>;
  /** Those drawn as held still. */
  held(): string[];
  /** Everything asked for since the test began. */
  runs: Run[];
  /** Their time is over. */
  finish(): void;
  /** `ms`: what --pu-duration-fast says where the lists stand (0 where less motion is asked for). */
  takes(ms: number): void;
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
    const one: Run = { on: this, frames, options, live: true, onfinish: null, cancel: () => void (one.live = false) };
    runs.push(one);
    return one;
  };
  // Said of every element: this DOM hands no token down.
  const sheet = dom.document.head.appendChild(dom.document.createElement('style'));
  const takes = (ms: number): void => void (sheet.textContent = `* { --pu-duration-fast: ${ms}ms }`);
  takes(140);
  const live = (): Run[] => runs.filter((run) => run.live);
  return {
    runs,
    going: () => Object.fromEntries(live().map((run) => [nameOf(run.on), parseFloat(/translateY\((.*)px\)/.exec(String(run.frames[0]!.transform))![1]!)])),
    held: () => [...dom.document.querySelectorAll<HTMLElement>('[data-settling="held"]')].map(nameOf),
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
