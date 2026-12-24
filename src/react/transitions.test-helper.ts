// For the transitions' tests only (named *.test-helper.ts, so a published build leaves it out): an application round a
// Scenes view with a TransitionLane over its strip, which keeps the film, its transitions and what is chosen, and writes
// down what it is told. Its film is 184 frames long at 24 a second and fills the 736 px this DOM has for a strip, so that
// a frame is 4 px wide and every place can be worked out in the head.
import { dom, frame, key, pointer } from './dom.test-helper.ts';
import { mount, type Mounted } from './render.test-helper.ts';
import { act, createElement as h, useMemo, useState, type JSX, type ReactNode } from 'react';
import type { Ease } from '../time/types.ts';
import type { Scene } from './scene-places.ts';
import { ScenesView, type ScenesViewProps } from './scenes-view.ts';
import { Timeline, type TimelineProps } from './timeline.ts';
import { TransitionLane, type CutMove, type Join, type JoinKind, type TransitionLaneProps } from './transition-lane.ts';

export const FPS = 24;
/** A frame of the film, in px of the strip, where its scenes are 184 frames together. */
export const PX = 4;

/** Scenes a, b, c… of so many frames each. */
export const filmOf = (...lengths: number[]): Scene[] => lengths.map((frames, i) => ({ id: 'abcdefghij'[i]!, name: `Scene ${i + 1}`, seconds: frames / FPS }));
/** Its cuts stand at 204 px and at 444. */
export const THREE = filmOf(48, 60, 76);
/** The third scene is 32 px wide: no room for a chip at either of its ends. */
export const NARROW = filmOf(48, 60, 8, 68);

export const KINDS: readonly JoinKind[] = [
  { id: 'dissolve', name: 'Dissolve' },
  { id: 'push', name: 'Push', group: 'Moves' },
  { id: 'wipe', name: 'Wipe', group: 'Shapes' },
];
export const joinOf = (scene: string, frames: number, more: Partial<Join> = {}): Join => ({ scene, kind: 'dissolve', frames, ease: 'in-out' as Ease, ...more });
/** Twelve frames after the first scene, and nothing after the second. */
export const JOINS: readonly Join[] = [joinOf('a', 12)];

const round = (n: number): number => Math.round(n * 10000) / 10000;
export const written = (joins: readonly Join[]): string => joins.map(({ scene, kind, frames, ease }) => `${scene} ${kind} ${frames} ${ease}`).join(' + ') || 'none';
const cutWritten = ({ scene, seconds, next, nextSeconds }: CutMove): string => `${scene} ${round(seconds)} ${next} ${round(nextSeconds)}`;

type PointerMore = NonNullable<Parameters<typeof pointer>[3]>;
type KeyMore = NonNullable<Parameters<typeof key>[3]>;

export type LaneApp = {
  m: Mounted;
  /** What the application was told, in order: "Lengthen the transition: a dissolve 13 in-out", "cut input a 2.0417 b 2.4583"… */
  told: string[];
  /** The same since the last time it was asked for. */
  news(): string[];
  joins(): readonly Join[];
  film(): readonly Scene[];
  set(more: Partial<TransitionLaneProps>): void;
  setView(more: Partial<ScenesViewProps>): void;
  setTimeline(more: Partial<TimelineProps>): void;
  change(to: { scenes?: readonly Scene[]; joins?: readonly Join[]; chosen?: string | null; time?: number; lane?: boolean }): void;
  chip(scene: string): HTMLElement;
  edge(scene: string): HTMLElement;
  tile(scene: string): HTMLElement;
  scroller: HTMLElement;
  /** Where a cut stands in the view, and how wide what is on it is written to be. */
  at(scene: string): { x: number; width: number };
  down(on: Element, x: number, more?: PointerMore): Promise<void>;
  move(...xs: number[]): Promise<void>;
  up(x: number): Promise<void>;
  drag(on: Element, xs: readonly number[], more?: PointerMore): Promise<void>;
  /** Down and up where it is. */
  press(on: Element, x: number, more?: PointerMore): Promise<void>;
  /** A key on what has the keyboard (or on a chip, given it first), and let go. */
  key(name: string, more?: KeyMore): Promise<void>;
  /** Held down: a press and so many repeats, not let go. */
  hold(name: string, times: number, more?: KeyMore): Promise<void>;
  release(name: string): Promise<void>;
  focus(scene: string): Promise<void>;
  scrolled(to?: number): Promise<void>;
  said(): string;
  /** The words over what is in hand. */
  tag(): string | null;
};

export type LaneOptions = {
  scenes?: readonly Scene[];
  joins?: readonly Join[];
  chosen?: string | null;
  lane?: Partial<TransitionLaneProps>;
  view?: Partial<ScenesViewProps>;
  timeline?: Partial<TimelineProps>;
  /** Of what a gesture tells, the application takes everything (the default), its commit alone, or nothing. */
  takes?: 'all' | 'commits' | 'nothing';
  /** Its commits are answered `false`. */
  refuses?: boolean;
  /** What stands round the lane inside the view (it is then drawn from there through a portal). */
  wrap?(lane: ReactNode): ReactNode;
  /** What stands round the whole view: a density, a provider. */
  round?(view: ReactNode): ReactNode;
};

/** How a frame passes: the page's own, or the test file's clock where it has one. */
export const frames = { next: frame };

export function openLane(options: LaneOptions = {}): LaneApp {
  const { takes = 'all', refuses = false } = options;
  const told: string[] = [];
  let read = 0;
  let joins: readonly Join[] = [];
  let film: readonly Scene[] = [];
  let change!: LaneApp['change'];
  let setLane!: (more: Partial<TransitionLaneProps>) => void;
  let setView!: (more: Partial<ScenesViewProps>) => void;
  let setTimeline!: (more: Partial<TimelineProps>) => void;
  const no = refuses ? (false as unknown as void) : undefined;
  const applies = takes === 'all';
  const commits = takes !== 'nothing' && !refuses;

  function App(): JSX.Element {
    const [state, setState] = useState({ scenes: options.scenes ?? THREE, joins: options.joins ?? JOINS, chosen: options.chosen ?? null, time: 0, lane: true });
    const [lane, lane$] = useState<Partial<TransitionLaneProps>>(options.lane ?? {});
    const [view, view$] = useState<Partial<ScenesViewProps>>(options.view ?? {});
    const [timeline, timeline$] = useState(options.timeline);
    change = (to) => act(() => setState((was) => ({ ...was, ...to })));
    setLane = (more) => act(() => lane$((was) => ({ ...was, ...more })));
    setView = (more) => act(() => view$((was) => ({ ...was, ...more })));
    setTimeline = (more) => act(() => timeline$((was) => ({ ...was, ...more })));
    ({ joins, scenes: film } = state);
    const lengths = ({ scene, seconds, next, nextSeconds }: CutMove): void =>
      setState((was) => ({ ...was, scenes: was.scenes.map((s) => (s.id === scene ? { ...s, seconds } : s.id === next ? { ...s, seconds: nextSeconds } : s)) }));
    const row = h(TransitionLane, {
      key: 'lane',
      joins: state.joins,
      kinds: KINDS,
      selected: state.chosen,
      onSelect: (chosen) => {
        told.push(`chosen ${chosen}`);
        setState((was) => ({ ...was, chosen }));
      },
      onJoinsInput: (next, gesture) => {
        told.push(`input ${written(next)} [${gesture}]`);
        if (applies) setState((was) => ({ ...was, joins: next }));
      },
      onJoinsCommit: ({ value, label, gesture }) => {
        told.push(`${label}: ${written(value)} [${gesture}]`);
        if (commits) setState((was) => ({ ...was, joins: value }));
        return no;
      },
      onJoinsCancel: (from, gesture) => {
        told.push(`back to ${written(from)} [${gesture}]`);
        if (applies) setState((was) => ({ ...was, joins: from }));
      },
      onCutInput: (cut, gesture) => {
        told.push(`cut input ${cutWritten(cut)} [${gesture}]`);
        if (applies) lengths(cut);
      },
      onCutCommit: ({ value, from, label, gesture }) => {
        told.push(`${label}: ${cutWritten(value)} from ${cutWritten(from)} [${gesture}]`);
        if (commits) lengths(value);
        return no;
      },
      onCutCancel: (from, gesture) => {
        told.push(`cut back to ${cutWritten(from)} [${gesture}]`);
        if (applies) lengths(from);
      },
      ...lane,
    } as TransitionLaneProps);
    const overlapping = useMemo(() => state.scenes.map((s) => ({ ...s, join: (state.joins.find((join) => join.scene === s.id)?.frames ?? 0) / FPS })), [state.scenes, state.joins]);
    const shown = state.lane ? (options.wrap ? options.wrap(row) : row) : null;
    const strip = h(ScenesView, {
      // An application whose scenes overlap gives each the seconds of its transition: the one value it keeps them in.
      scenes: view.overlap ? overlapping : state.scenes,
      open: state.scenes[0]?.id ?? '',
      onOpen: (id) => void told.push(`open ${id}`),
      onLengthInput: () => {},
      onLengthCommit: ({ value }) => {
        told.push(`length ${value.scene} ${round(value.seconds)}`);
        setState((was) => ({ ...was, scenes: was.scenes.map((s) => (s.id === value.scene ? { ...s, seconds: value.seconds } : s)) }));
      },
      onOrderCommit: () => {},
      ...(timeline
        ? {}
        : {
            fps: FPS,
            time: state.time,
            onTime: (time: number, how: string) => {
              told.push(`time ${round(time)} ${how}`);
              setState((was) => ({ ...was, time }));
            },
          }),
      ...view,
      children: shown,
    });
    const whole = timeline ? h(Timeline, { rows: [], length: state.scenes[0]?.seconds ?? 0, fps: FPS, time: 0, onTime: () => {}, ...timeline } as TimelineProps, strip, timeline.children) : strip;
    return h('div', null, options.round ? options.round(whole) : whole);
  }

  // What a test before it had said is not this one's.
  dom.document.querySelector('[data-pop-ui-announcer]')?.remove();
  const m = mount(h(App));
  let held: PointerMore = {};
  let holder: Element | null = null;
  const holding = (): Element | Window => (holder?.isConnected ? holder : dom);
  const q = <E extends HTMLElement>(selector: string): E => m.host.querySelector(selector) as unknown as E;
  const focused = (): Element => {
    const on = dom.document.activeElement;
    assertOn(on);
    return on!;
  };
  const assertOn = (on: Element | null): void => {
    if (!on || on === dom.document.body) throw new Error('nothing has the keyboard');
  };
  const app: LaneApp = {
    m,
    told,
    news: () => {
      const since = told.slice(read);
      read = told.length;
      return since;
    },
    joins: () => joins,
    film: () => film,
    set: (more) => setLane(more),
    setView: (more) => setView(more),
    setTimeline: (more) => setTimeline(more),
    change: (to) => change(to),
    chip: (scene) => q(`[data-pu-join="${scene}"]`),
    edge: (scene) => q(`[data-pu-join="${scene}"] [data-pu-edge]`),
    tile: (scene) => q(`[data-pu-scene="${scene}"]`),
    get scroller() {
      return q('.pu-scenes__scroller');
    },
    at: (scene) => {
      const { left, width } = app.chip(scene).style;
      return { x: round(parseFloat(left) - app.scroller.scrollLeft), width: round(parseFloat(width) || 0) };
    },
    down: async (on, x, more = {}) => {
      held = { pointerId: more.pointerId ?? 1, pointerType: more.pointerType ?? 'mouse' };
      holder = on.closest('[data-pu-join]') ?? on.closest('.pu-scenes__scroller');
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
    drag: async (on, xs, more) => {
      await app.down(on, xs[0]!, more);
      await app.move(...xs.slice(1));
      await app.up(xs.at(-1)!);
    },
    press: async (on, x, more) => {
      await app.down(on, x, more);
      await app.up(x);
      // A browser makes a click of it, on what both were on.
      await act(async () => void on.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: 10 })));
    },
    key: async (name, more) => {
      const on = focused();
      await act(async () => key(on, 'keydown', name, more));
      await act(async () => key(on.isConnected ? on : focused(), 'keyup', name, more));
    },
    hold: async (name, times, more) => {
      const on = focused();
      await act(async () => key(on, 'keydown', name, more));
      for (let n = 0; n < times; n += 1) await act(async () => key(on, 'keydown', name, { ...more, repeat: true }));
    },
    release: async (name) => {
      await act(async () => key(focused(), 'keyup', name));
    },
    focus: async (scene) => {
      await act(async () => app.chip(scene).focus());
    },
    scrolled: async (to) => {
      if (to !== undefined) app.scroller.scrollLeft = to;
      await act(async () => {
        app.scroller.dispatchEvent(new dom.Event('scroll'));
        await frames.next();
      });
    },
    said: () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '',
    tag: () => {
      const el = q('.pu-scenes__tag');
      return el.hidden ? null : el.textContent;
    },
  };
  return app;
}
