// For the scenes' tests only (named *.test-helper.ts, so a published build leaves it out): an application round the
// Scenes view, which keeps the film, what is open, the moment and what is chosen, and writes down what it is told.
import { dom, frame, key, pointer } from './dom.test-helper.ts';
import { cleanup, mount, type Mounted } from './render.test-helper.ts';
import { mock } from 'node:test';
import { act, createElement as h, useState, type JSX, type ReactNode } from 'react';
import { FILM, layersOf, type FilmScene } from './film.test-helper.ts';
import { insertBlock } from './scene-order.ts';
import type { Scene } from './scene-places.ts';
import { ScenesView, type ScenesViewProps } from './scenes-view.ts';
import { INSET } from './timeline-math.ts';
import { Timeline, type TimelineProps } from './timeline.ts';

export type FilmApp = {
  m: Mounted;
  /** What the application was told, in order: "open scene-4", "time 1.5 scrub", "chosen a b", "length …". */
  told: string[];
  /** The film as the application has it now. */
  film(): readonly Scene[];
  /** Another set of props for the view, on top of the application's own. */
  set(more: Partial<ScenesViewProps>): void;
  setTimeline(more: Partial<TimelineProps>): void;
  /** The application changes something by itself. */
  change(to: { scenes?: readonly Scene[]; open?: string; time?: number }): void;
  root: HTMLElement;
  strip: HTMLElement;
  scroller: HTMLElement;
  tile(n: number): HTMLElement;
  /** Where a scene (by its number) stands in the view: its start, its middle, its end. */
  at(n: number): { from: number; middle: number; to: number };
  /** The ids of the tiles that carry an attribute, in order. */
  having(attribute: string): string[];
  /** The start or the end of a scene, that a drag takes. */
  grip(n: number, end?: 'start' | 'end'): HTMLElement;
  /** A pointer goes down on something of the strip at a place of the view, moves a frame at a time, and is let go. */
  down(on: Element, x: number, more?: PointerMore): Promise<void>;
  move(...xs: number[]): Promise<void>;
  up(x: number): Promise<void>;
  /** The keys held from now on by who has the pointer down. */
  holdKeys(keys: PointerMore): void;
  /** The three in one: down at the first place, over the others, up at the last. */
  drag(on: Element, xs: readonly number[], more?: PointerMore): Promise<void>;
  /** A press on the middle of a scene. */
  press(n: number, more?: PointerMore): Promise<void>;
  /** A key on what has the keyboard, or on the strip. */
  key(name: string, more?: KeyMore): Promise<void>;
  /** What a browser does once the strip has scrolled: says so, and the scenes there are drawn. */
  scrolled(to?: number): Promise<void>;
  /** What was last said aloud. */
  said(): string;
  /** The moment on the playhead's flag. */
  flag(): string;
};
type PointerMore = NonNullable<Parameters<typeof pointer>[3]>;
type KeyMore = NonNullable<Parameters<typeof key>[3]>;

export type FilmOptions = {
  scenes?: readonly Scene[];
  open?: string;
  time?: number;
  view?: Partial<ScenesViewProps>;
  timeline?: Partial<TimelineProps>;
  /** Outside a Timeline: the application's moment is the film's. */
  alone?: boolean;
  /** The application says no: what it is told changes nothing, and it answers `false`. */
  refuses?: boolean;
  wrap?(view: ReactNode): ReactNode;
};

const round = (n: number): number => Math.round(n * 1000) / 1000;

/** How a frame passes: the page's own, or the test file's clock where it has one. */
export const frames = { next: frame };

export function openFilm(options: FilmOptions = {}): FilmApp {
  const told: string[] = [];
  let film: readonly Scene[] = options.scenes ?? FILM;
  let setView!: (more: Partial<ScenesViewProps>) => void;
  let setAround!: (more: Partial<TimelineProps>) => void;
  let change!: (to: { scenes?: readonly Scene[]; open?: string; time?: number }) => void;
  const no = options.refuses ? (false as unknown as void) : undefined;

  function App(): JSX.Element {
    const [state, setState] = useState({ scenes: film, open: options.open ?? film[0]?.id ?? '', time: options.time ?? 0 });
    const [view, view$] = useState<Partial<ScenesViewProps>>(options.view ?? {});
    const [around, around$] = useState<Partial<TimelineProps>>(options.timeline ?? {});
    setView = (more) => act(() => view$((was) => ({ ...was, ...more })));
    setAround = (more) => act(() => around$((was) => ({ ...was, ...more })));
    change = (to) => act(() => setState((was) => ({ ...was, ...to })));
    film = state.scenes;
    const say = (words: string, next?: Partial<typeof state>): void => {
      told.push(words);
      if (next && !options.refuses) setState((was) => ({ ...was, ...next }));
    };
    const open = state.scenes.find((scene) => scene.id === state.open) as FilmScene | undefined;
    const props: ScenesViewProps = {
      scenes: state.scenes,
      open: state.open,
      onOpen: (id) => say(`open ${id}`, { open: id, ...(options.alone ? {} : { time: 0 }) }),
      onSelect: (ids) => say(`chosen ${ids.join(' ')}`.trim()),
      onLengthInput: ({ scene, seconds }) => say(`length ${scene} ${round(seconds)} input`),
      onLengthCommit: ({ value, from }) => {
        say(`length ${value.scene} ${round(from.seconds)} to ${round(value.seconds)}`, { scenes: state.scenes.map((s) => (s.id === value.scene ? { ...s, seconds: value.seconds } : s)) });
        return no;
      },
      onLengthCancel: (from) => say(`length ${from.scene} back to ${round(from.seconds)}`),
      onOrderCommit: ({ value }) => {
        const byId = new Map(state.scenes.map((s) => [s.id, s]));
        say(`order ${value.join(' ')}`, { scenes: value.map((id) => byId.get(id)!) });
        return no;
      },
      onOrderCancel: () => say('order back'),
      onTimeInput: (seconds) => say(`film ${round(seconds)} input`),
      ...(options.alone ? { time: state.time, onTime: (seconds: number, how: string) => say(`time ${round(seconds)} ${how}`, { time: seconds }) } : {}),
      ...view,
    };
    const drawn = h(ScenesView, props);
    const placed = options.wrap ? options.wrap(drawn) : drawn;
    if (options.alone) return h('div', null, placed);
    return h(
      Timeline,
      {
        rows: open ? layersOf(open).slice(0, 6) : [],
        length: open?.seconds ?? 0,
        fps: 30,
        time: state.time,
        onTime: (t: number, how: string) => say(`time ${round(t)} ${how}`, { time: t }),
        ...around,
      } as TimelineProps,
      placed,
    );
  }
  const m = mount(h(App));
  /** The pointer that is down: its later events are of its kind, and come to the element that captured it. */
  let held: PointerMore = {};
  let holder: Element | null = null;
  const holding = (): Element | Window => (holder?.isConnected ? holder : dom);
  const q = <E extends HTMLElement>(selector: string): E => m.host.querySelector(selector) as unknown as E;
  const app: FilmApp = {
    m,
    told,
    film: () => film,
    set: (more) => setView(more),
    setTimeline: (more) => setAround(more),
    change: (to) => change(to),
    get root() {
      return q('.pu-scenes');
    },
    get strip() {
      return q('.pu-scenes__strip');
    },
    get scroller() {
      return q('.pu-scenes__scroller');
    },
    tile: (n) => q(`[data-pu-scene="${film[n - 1]!.id}"]`),
    at: (n) => {
      const el = app.tile(n);
      const from = parseFloat(el.style.left) - 1 - app.scroller.scrollLeft;
      const width = parseFloat(el.style.width) + 2;
      return { from, middle: from + width / 2, to: from + width };
    },
    having: (attribute) => [...m.host.querySelectorAll(`.pu-scenes__tile[${attribute}]`)].map((el) => el.getAttribute('data-pu-scene')!),
    grip: (n, end = 'end') => app.tile(n).querySelector<HTMLElement>(`[data-pu-grip="${end}"]`)!,
    down: async (on, x, more = {}) => {
      held = { pointerId: more.pointerId ?? 1, pointerType: more.pointerType ?? 'mouse' };
      holder = on.closest('.pu-scenes__scroller');
      await act(async () => pointer(on, 'pointerdown', x, more));
    },
    move: async (...xs) => {
      for (const x of xs) {
        await act(async () => {
          pointer(holding(), 'pointermove', x, held);
          await frames.next();
        });
      }
    },
    up: async (x) => {
      await act(async () => pointer(holding(), 'pointerup', x, held));
    },
    holdKeys: (keys) => {
      held = { ...held, ...keys };
    },
    drag: async (on, xs, more) => {
      await app.down(on, xs[0]!, more);
      await app.move(...xs.slice(1));
      await app.up(xs.at(-1)!);
    },
    press: async (n, more) => {
      const { middle } = app.at(n);
      await app.drag(app.tile(n), [middle], more);
    },
    key: async (name, more) => {
      const on = dom.document.activeElement;
      await act(async () => key(on && on !== dom.document.body ? on : app.strip, 'keydown', name, more));
    },
    scrolled: async (to) => {
      if (to !== undefined) app.scroller.scrollLeft = to;
      await act(async () => {
        app.scroller.dispatchEvent(new dom.Event('scroll'));
        await frames.next();
      });
    },
    said: () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '',
    flag: () => q('.pu-scenes__flag').textContent ?? '',
  };
  return app;
}

/** The page's timers held still for one test: they go by when it says so. */
export const withTimers = async (run: (tick: (ms: number) => Promise<void>) => Promise<void>): Promise<void> => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await run((ms) => act(async () => mock.timers.tick(ms)));
  } finally {
    cleanup();
    // One still to come, cleared by the next test, would take another out of that test's own clock.
    mock.timers.runAll();
    mock.timers.reset();
  }
};

/** A page that hides a part (by its class) and shows it: without a box it has no width, stands at 0 and cannot be put elsewhere. */
export function hiding(part: string, room: number): { to(room: number): Promise<void>; stop(): void } {
  const undo: (() => void)[] = [];
  /** One property of every element, answered here instead; what it was is given back at the end. */
  const instead = (name: string, make: (was: PropertyDescriptor) => PropertyDescriptor): PropertyDescriptor => {
    const proto = dom.HTMLElement.prototype as object;
    const own = Object.getOwnPropertyDescriptor(proto, name);
    let owner = proto;
    while (!Object.getOwnPropertyDescriptor(owner, name)) owner = Object.getPrototypeOf(owner) as object;
    const was = Object.getOwnPropertyDescriptor(owner, name)!;
    Object.defineProperty(proto, name, { configurable: true, ...make(was) });
    undo.push(() => void (own ? Object.defineProperty(proto, name, own) : delete (proto as Record<string, unknown>)[name]));
    return was;
  };
  const isIt = (el: Element): boolean => el.classList.contains(part);
  let now = room;
  instead('clientWidth', (was) => ({ get(this: HTMLElement) { return isIt(this) ? now : was.get!.call(this); } }));
  const scrollLeft = instead('scrollLeft', (was) => ({
    get(this: HTMLElement) { return isIt(this) && !now ? 0 : was.get!.call(this); },
    set(this: HTMLElement, to: number) { if (!isIt(this) || now) was.set!.call(this, to); },
  }));
  const view = dom as unknown as { ResizeObserver: unknown };
  const had = view.ResizeObserver;
  const told = new Set<() => void>();
  view.ResizeObserver = class {
    readonly tell: () => void;
    constructor(tell: () => void) { this.tell = tell; }
    observe(el: Element): void { if (isIt(el)) told.add(this.tell); }
    disconnect(): void { told.delete(this.tell); }
  };
  undo.push(() => void (view.ResizeObserver = had));
  return {
    to: (next) => act(async () => {
      now = next;
      // A browser may forget where a thing with no box stood.
      if (!now) for (const el of dom.document.querySelectorAll(`.${part}`)) scrollLeft.set!.call(el, 0);
      for (const tell of told) tell();
    }),
    stop: () => undo.forEach((back) => back()),
  };
}

/** The order of the film with some of it elsewhere, as the application is told it. */
export const ordered = (scenes: readonly Scene[], ids: readonly string[], slot: number): string => `order ${insertBlock(scenes.map((s) => s.id), new Set(ids), slot).join(' ')}`;

export { dom, INSET };
