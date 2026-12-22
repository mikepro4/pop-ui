// For the tests of the parts that say how things move only (named *.test-helper.ts, so a published build leaves it
// out): SpringPad and StaggerPad under a consumer (consumers.test-helper.ts), their pictures laid out at a size, what a
// picture says read from the elements alone, and an animation that remembers what it was asked to play, which this DOM
// has not.
import { dom, drawAt } from './dom.test-helper.ts';
import { mountTree, sizeAll } from './render.test-helper.ts';
import type { TestContext } from 'node:test';
import { act, createElement as h, useState, type JSX, type ReactNode } from 'react';
import type { Stagger } from '../time/stagger.ts';
import type { Ease } from '../time/types.ts';
import { inHold, newProbe, useConsumer, type Consumer, type Probe } from './consumers.test-helper.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { SpringPad, type SpringPadProps } from './spring-pad.ts';
import { StaggerPad, type StaggerPadProps } from './stagger-pad.ts';
import { ValueRow } from './value-row.ts';

export type Tree = ReturnType<typeof mountTree>;

/** For a test whose finger drags or taps: a press held still for 450 ms opens a menu, and those are the machine's own, so
 *  a slow one would hold it. No time passes in the test it is called in; the runner gives the timers back after it. */
export const holdsWait = (t: TestContext): void => t.mock.timers.enable({ apis: ['setTimeout'] });

/** Where a page puts a pad under a finger: by itself, under a menu provider whose registry has a line of its own for
 *  easings and staggers ("Pin it"), in an inspector's row, and in such a row under a provider. */
const pinned = defineMenus({ commands: { pin: { label: 'Pin it', run() {} } }, menus: { page: ['pin'] }, window: 'page', extend: { easing: ['pin'], stagger: ['pin'] } });
const underTouch = (page: ReactNode): ReactNode => h('div', { 'data-density': 'touch' }, page);
const inRow = (page: ReactNode): ReactNode => h(ValueRow.Custom, { label: 'Motion', onReset() {}, children: page as JSX.Element });
const provided = (page: ReactNode): ReactNode => h(ContextMenuProvider, { registry: pinned, children: h('div', null, page) });
export const PLACES: Readonly<Record<'alone' | 'under a provider' | 'in a row' | 'in a row under a provider', (page: ReactNode) => ReactNode>> = {
  alone: underTouch,
  'under a provider': (page) => underTouch(provided(page)),
  'in a row': (page) => underTouch(inRow(page)),
  'in a row under a provider': (page) => underTouch(provided(inRow(page))),
};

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
    /** What the line says before the spelling: the facts, or the sentence in their place. */
    facts: () => Array.from(t.host.querySelectorAll<HTMLElement>('.pu-springpad__facts:not([hidden]) > *, .pu-springpad__note:not([hidden])')).map((el) => el.textContent),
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

/** StaggerPad under a consumer, its curve's square 200 by 150, its bars 300 px wide and 6 px apart (a tick's line 16). */
export function mountStagger(consumer: Consumer, start: Stagger, more: Partial<StaggerPadProps> & { touch?: boolean; round?: (page: ReactNode) => ReactNode } = {}) {
  const { touch = false, round = (page) => page, ...first } = more;
  const unsize = [sizeAll('pu-bezierpad__pad', 200, 150), sizeAll('pu-staggerpad__rows', 300, 16)];
  const probe: Probe<Stagger> = newProbe<Stagger>(consumer, start);
  let set: (p: Partial<StaggerPadProps>) => void = () => {};
  function Page(): ReactNode {
    const c = useConsumer(probe, (v) => ({ ...v }));
    const [own, setOwn] = useState<Partial<StaggerPadProps>>(first);
    set = (p) => setOwn((o) => ({ ...o, ...p }));
    const pad = h(StaggerPad, { count: 5, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel, ...own, value: c.value });
    return touch ? h('div', { 'data-density': 'touch' }, pad) : pad;
  }
  const t = mountTree(round(inHold(h(Page))));
  for (const undo of unsize) undo();
  const layOut = (): void => {
    const count = own().count;
    const tall = count > 40 ? 16 : count * 6;
    for (const part of ['.pu-staggerpad__bars', '.pu-staggerpad__rows']) drawAt(t.q(part), 1, 300, tall);
    drawAt(t.q('.pu-bezierpad__pad'), 1, 200, 150);
  };
  const own = (): { count: number } => ({ count: first.count ?? 5 });
  layOut();
  const all = <E extends HTMLElement = HTMLElement>(selector: string): E[] => Array.from(t.host.querySelectorAll<E>(selector));
  return {
    probe,
    t,
    set: (p: Partial<StaggerPadProps>) => act(() => set(p)),
    root: () => t.q('.pu-staggerpad'),
    /** The listbox of pieces, and the bar of one of them. */
    bars: () => t.q('.pu-staggerpad__bars'),
    bar: (piece: number) => t.q(`.pu-staggerpad__bar[data-piece="${piece}"]`),
    options: () => all('[role="option"]'),
    handle: (which: 0 | 1) => t.host.querySelectorAll('.pu-bezierpad__handle')[which]!,
    square: () => t.q('.pu-bezierpad__pad'),
    curve: () => t.host.querySelector('.pu-bezierpad__curve')!.getAttribute('d')!,
    numbers: () => all<HTMLInputElement>('.pu-bezierpad__numbers input'),
    order: (name: string) => all<HTMLButtonElement>('.pu-segmented__segment').find((el) => el.textContent === name)!,
    gap: () => t.q<HTMLInputElement>('.pu-value-row input'),
    gapName: () => t.q('.pu-value-row__name'),
    read: () => t.q('.pu-staggerpad__read').textContent,
    again: () => t.host.querySelector<HTMLButtonElement>('.pu-staggerpad__again button'),
    picks: () => all<HTMLButtonElement>('.pu-easelibrary__pick'),
    tag: () => t.host.querySelector<HTMLElement>('.pu-staggerpad__tag'),
  };
}

/** What the bars say, read from their styles: each piece's start, and the spread, as shares of the width they stand on. */
export function readBars(root: Element): { starts: number[]; widths: number[]; spread: number } {
  const share = (n: string): number => parseFloat(n) / 100;
  const bars = [...root.querySelectorAll<HTMLElement>('.pu-staggerpad__bar')];
  return {
    starts: bars.map((el) => share(el.style.left)),
    widths: bars.map((el) => share(el.style.width)),
    spread: share(root.querySelector<HTMLElement>('.pu-staggerpad__spread')!.style.width),
  };
}

/** The places of the ticks drawn over a line `width` pixels long, from the first to the last. */
export function readTicks(root: Element): number[] {
  const drawn = [...root.querySelectorAll('.pu-staggerpad__ticks path')].map((el) => el.getAttribute('d')!).join('');
  return [...drawn.matchAll(/M([\d.]+) 0V1/g)].map((m) => Number(m[1]) - 0.5).sort((a, b) => a - b);
}
