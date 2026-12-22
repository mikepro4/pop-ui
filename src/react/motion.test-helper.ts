// For the tests of the parts that say how things move only (named *.test-helper.ts, so a published build leaves it
// out): SpringPad under a consumer (consumers.test-helper.ts), its picture laid out at a size, what its picture says read
// from the elements alone, and an animation that remembers what it was asked to play, which this DOM has not.
import { dom, drawAt } from './dom.test-helper.ts';
import { mountTree, sizeAll } from './render.test-helper.ts';
import { act, createElement as h, useState, type ReactNode } from 'react';
import type { Ease } from '../time/types.ts';
import { inHold, newProbe, useConsumer, type Consumer, type Probe } from './consumers.test-helper.ts';
import { SpringPad, type SpringPadProps } from './spring-pad.ts';

export type Tree = ReturnType<typeof mountTree>;

/** SpringPad under a consumer, its picture `width` by `height`, its tracks 200 px long. */
export function mountSpring(consumer: Consumer, start: Ease, more: Partial<SpringPadProps> & { touch?: boolean; width?: number; height?: number; round?: (page: ReactNode) => ReactNode } = {}) {
  const { touch = false, width = 320, height = 150, round = (page) => page, ...first } = more;
  const unsize = sizeAll('pu-springpad__graph', width, height);
  const probe: Probe<Ease> = newProbe<Ease>(consumer, start);
  let set: (p: Partial<SpringPadProps>) => void = () => {};
  function Page(): ReactNode {
    const c = useConsumer(probe);
    const [own, setOwn] = useState<Partial<SpringPadProps>>(first);
    set = (p) => setOwn((o) => ({ ...o, ...p }));
    const pad = h(SpringPad, { onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel, ...own, ease: c.value });
    return touch ? h('div', { 'data-density': 'touch' }, pad) : pad;
  }
  const t = mountTree(round(inHold(h(Page))));
  unsize();
  drawAt(t.q('.pu-springpad__graph'), 1, width, height);
  const tracks = (): HTMLElement[] => Array.from(t.host.querySelectorAll<HTMLElement>('[role="slider"]'));
  for (const track of tracks()) drawAt(track, 1, 200, 24);
  return {
    probe,
    t,
    set: (p: Partial<SpringPadProps>) => act(() => set(p)),
    root: () => t.q('.pu-springpad'),
    graph: () => t.q('.pu-springpad__graph'),
    feels: () => tracks()[0]!,
    bounce: () => tracks()[1]!,
    facts: () => Array.from(t.host.querySelectorAll<HTMLElement>('.pu-springpad__fact:not([hidden]):not(.pu-springpad__stored)')).map((el) => el.textContent),
    stored: () => t.q('.pu-springpad__spelling').textContent,
    settle: () => t.q<HTMLButtonElement>('.pu-springpad__settle') as HTMLButtonElement | null,
  };
}

export type Read = {
  /** The curve's points, in pixels, as the path is written. */
  points: [number, number][];
  /** The heights of 0 and of 1, and where each of the upright marks stands. */
  zero: number;
  one: number;
  left: number;
  right: number;
  feels: number;
  settles: number;
  /** The word beside the mark where it lands. */
  lands: string | null;
  /** The curve's height at a place across, on the straight stretch between the two points it is drawn through. */
  heightAt(x: number): number;
};

/** What a spring pad's picture says, read from its elements and nothing else. */
export function readPicture(root: Element): Read {
  const get = (name: string, attribute: string): number => Number(root.querySelector(`.pu-springpad__${name}`)!.getAttribute(attribute));
  const points = [...root.querySelector('.pu-springpad__curve')!.getAttribute('d')!.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m): [number, number] => [Number(m[1]), Number(m[2])]);
  return {
    points,
    zero: get('zero', 'y1'),
    one: get('one', 'y1'),
    left: get('zero', 'x1'),
    right: get('zero', 'x2'),
    feels: get('feels', 'x1'),
    settles: get('settles', 'x1'),
    lands: root.querySelectorAll('.pu-springpad__word')[1]!.textContent,
    heightAt: (x) => between(points, x),
  };
}

/** Where the dot stands, in pixels of a box, read from its style. */
export function readDot(root: Element, width: number, height: number): [number, number] {
  const { left, top } = root.querySelector<HTMLElement>('.pu-springpad__dot')!.style;
  return [(parseFloat(left) / 100) * width, (parseFloat(top) / 100) * height];
}

/** The second number of a run of points at a place of the first, straight between two of them. */
export function between(points: readonly (readonly [number, number])[], x: number): number {
  let i = 1;
  while (i < points.length - 1 && points[i]![0] < x) i += 1;
  const [a, b] = [points[i - 1]!, points[i]!];
  return b[0] === a[0] ? b[1] : a[1] + ((b[1] - a[1]) * (Math.min(b[0], Math.max(a[0], x)) - a[0])) / (b[0] - a[0]);
}

/** The browser's watcher of what is in view, made up: everything is, until `scroll(false)` says it has gone. */
const seen = new Set<Watcher>();
let inView = true;
class Watcher {
  heard: IntersectionObserverCallback;
  on = new Set<Element>();
  constructor(heard: IntersectionObserverCallback) {
    this.heard = heard;
    seen.add(this);
  }
  tell(target: Element): void {
    this.heard([{ target, isIntersecting: inView } as unknown as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
  observe(target: Element): void {
    this.on.add(target);
    this.tell(target);
  }
  unobserve(target: Element): void {
    this.on.delete(target);
  }
  disconnect(): void {
    seen.delete(this);
  }
}
Object.defineProperty(dom, 'IntersectionObserver', { configurable: true, writable: true, value: Watcher });
/** Everything watched comes into view, or leaves it. */
export function scroll(into: boolean): void {
  inView = into;
  act(() => {
    for (const watcher of [...seen]) for (const el of [...watcher.on]) watcher.tell(el);
  });
}

/** A device whose person asked for less motion, or did not; `change` says it has changed. Returns the way back too. */
export function lessMotion(asked: boolean): { change(to: boolean): void; stop(): void } {
  const had = dom.matchMedia;
  let on = asked;
  const heard = new Set<() => void>();
  (dom as unknown as { matchMedia: unknown }).matchMedia = (media: string) => ({
    media,
    get matches() {
      return on && media.includes('reduce');
    },
    addEventListener: (_type: string, fn: () => void) => void heard.add(fn),
    removeEventListener: (_type: string, fn: () => void) => void heard.delete(fn),
  });
  return {
    change: (to) => {
      on = to;
      act(() => {
        for (const fn of [...heard]) fn();
      });
    },
    stop: () => void ((dom as unknown as { matchMedia: unknown }).matchMedia = had),
  };
}

export type Played = { on: Element; frames: Keyframe[]; options: KeyframeAnimationOptions; live: boolean };

/** Gives every element an `animate` that plays nothing and remembers what it was asked; the way back takes it away. */
export function watchAnimations(): { played: Played[]; live(): Played[]; stop(): void } {
  const proto = dom.HTMLElement.prototype as unknown as { animate?: unknown };
  const before = proto.animate;
  const played: Played[] = [];
  proto.animate = function (this: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
    const one: Played = { on: this, frames, options, live: true };
    played.push(one);
    return { cancel: () => void (one.live = false), finished: Promise.resolve() };
  };
  return {
    played,
    live: () => played.filter((p) => p.live),
    stop: () => {
      if (before === undefined) delete proto.animate;
      else proto.animate = before;
    },
  };
}
