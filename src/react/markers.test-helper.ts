// For the markers' tests only (named *.test-helper.ts, so a published build leaves it out): a page with a timeline, a
// list of markers and a span that loops, everything it was told, and boxes for what stands on the ruler, which the
// small DOM lays out nowhere.
import { dom, key, pointer } from './dom.test-helper.ts';
import { runFrame, useTestClock } from './clock.test-helper.ts';
import { mount, type Mounted } from './render.test-helper.ts';
import { act, createElement as h, createRef, useState, type ReactNode } from 'react';
import { applyMoves } from '../time/moves.ts';
import { Markers, type Marker, type MarkersActs, type MarkersProps, type WorkArea } from './markers.ts';
import { NUB_PX } from './markers-model.ts';
import type { TimelineRow } from './timeline-context.ts';
import { Timeline, type TimelineProps } from './timeline.ts';
import type { Commit } from './types.ts';

// The page's time is the test's own: two presses are as near each other as the test makes them, however slow the machine.
useTestClock();

export const LENGTH = 4;
export const FPS = 24;
/** The lanes' width in a DOM with no layout is 760 px, with 12 px kept at each end. */
export const PPS = (760 - 24) / LENGTH;
export const NAMES = 200;
export const xAt = (t: number): number => NAMES + 12 + t * PPS;
export const ROWS: TimelineRow[] = [
  { kind: 'bar', id: 'title', name: 'Title', from: 0.5, to: 1.5 },
  { kind: 'track', id: 'opacity', name: 'Opacity', depth: 1, keys: [{ id: 'k', t: 1, v: 0, ease: 'linear' }] },
];

export type Told = {
  markers: Commit<readonly Marker[]>[];
  areas: Commit<WorkArea | null>[];
  inputs: (readonly Marker[])[];
  spans: (WorkArea | null)[];
  cancels: unknown[];
  times: [number, string][];
  scrubs: number[];
  keys: number[];
  bars: number[];
};

export type Page = {
  m: Mounted;
  told: Told;
  acts: MarkersActs;
  /** What the page holds now. */
  now(): { markers: readonly Marker[]; area: WorkArea | null; time: number };
  /** The page changes something of its own. */
  set(to: { markers?: readonly Marker[]; area?: WorkArea | null; time?: number; length?: number }): void;
  root(): HTMLElement;
  /** A flag's tab, the grip at its end, a grip of the span or the whole of it. */
  tab(id: string): HTMLElement;
  end(id: string): HTMLElement;
  loop(piece: 'from' | 'to' | 'area'): HTMLElement;
  /** The moment that holds a drag, by its kind; 'none'. */
  guide(): string;
  /** Where a marker is drawn: on the ruler and in the lanes. */
  drawn(id: string): number[];
  /** Where the span is drawn: its start and its length, and the two shades' edges. */
  span(): number[];
};

export type Given = {
  markers?: readonly Marker[];
  area?: WorkArea | null;
  time?: number;
  /** What the page does with what it is told. Default all of it. */
  applies?: 'all' | 'commits' | 'nothing';
  /** The page's answer to a commit; false refuses it, and it is not applied. */
  answers?: () => unknown;
  readonly?: boolean;
  props?: Partial<MarkersProps>;
  timeline?: Partial<TimelineProps>;
  /** What stands beside it in the timeline. */
  beside?: ReactNode;
  wrap?(page: ReactNode): ReactNode;
};

export function open(given: Given = {}): Page {
  const { applies = 'all', answers, props, timeline, beside, wrap = (page) => page } = given;
  dom.document.querySelector('[data-pop-ui-announcer]')?.replaceChildren();
  const told: Told = { markers: [], areas: [], inputs: [], spans: [], cancels: [], times: [], scrubs: [], keys: [], bars: [] };
  const acts = createRef<MarkersActs>();
  let ids = 0;
  let now = { markers: given.markers ?? [], area: given.area ?? null, time: given.time ?? 0 };
  let set: Page['set'] = () => undefined;
  const Editor = () => {
    const [page, setPage] = useState({ ...now, length: LENGTH, rows: ROWS });
    now = page;
    const change = (to: Partial<typeof page>): void => setPage((was) => ({ ...was, ...to }));
    set = (to) => act(() => change(to));
    const refused = (): boolean => (answers ? answers() === false : false);
    // A page that has applied the inputs of what it refuses puts back what it began from.
    const refuse = (from: Partial<typeof page>): void => {
      if (applies === 'all') change(from);
      return false as unknown as void;
    };
    const heard: Partial<MarkersProps> = given.readonly
      ? {}
      : {
          onMarkersInput: (markers) => {
            told.inputs.push(markers);
            if (applies === 'all') change({ markers });
          },
          onMarkersCommit: (c) => {
            told.markers.push(c);
            if (refused()) return refuse({ markers: c.from });
            if (applies !== 'nothing') change({ markers: c.value });
          },
          onMarkersCancel: (markers) => {
            told.cancels.push(markers);
            if (applies === 'all') change({ markers });
          },
          onWorkAreaInput: (area) => {
            told.spans.push(area);
            if (applies === 'all') change({ area });
          },
          onWorkAreaCommit: (c) => {
            told.areas.push(c);
            if (refused()) return refuse({ area: c.from });
            if (applies !== 'nothing') change({ area: c.value });
          },
          onWorkAreaCancel: (area) => {
            told.cancels.push(area);
            if (applies === 'all') change({ area });
          },
        };
    return wrap(
      h(
        Timeline,
        {
          length: page.length,
          fps: FPS,
          time: page.time,
          rows: page.rows,
          onTime: (time, how) => {
            told.times.push([time, how]);
            change({ time });
          },
          onTimeInput: (t) => void told.scrubs.push(t),
          onKeysCommit: (c) => {
            told.keys.push(c.value[0]!.t);
            setPage((was) => ({ ...was, rows: applyMoves(was.rows, c.value) as TimelineRow[] }));
          },
          onBarCommit: (c) => void told.bars.push(c.value.from),
          ...timeline,
        },
        h(Timeline.Ruler),
        h(Timeline.Playhead),
        h(Markers, {
          ref: acts,
          markers: page.markers,
          workArea: page.area,
          newId: () => `new${(ids += 1)}`,
          ...heard,
          ...props,
        }),
        beside,
      ),
    );
  };
  const m = mount(h(Editor));
  const el = (selector: string): HTMLElement => m.find(selector)!;
  const number = (value: string): number => Number(/\* ([-\d.e]+)\)/.exec(value)?.[1] ?? NaN);
  return {
    m,
    told,
    get acts() {
      return acts.current!;
    },
    now: () => ({ markers: now.markers, area: now.area, time: now.time }),
    set: (to) => set(to),
    root: () => el('.pu-timeline'),
    tab: (id) => el(`.pu-markers__flag[data-pu-marker="${id}"] .pu-markers__tab`),
    end: (id) => el(`.pu-markers__flag[data-pu-marker="${id}"] .pu-markers__end`),
    loop: (piece) => el(`.pu-workarea [data-pu-moment="${piece}"]`),
    guide: () => (el('.pu-timeline__guide').style.getPropertyValue('--pu-timeline-guide-on') === '1' ? el('.pu-timeline__guide').dataset.to! : 'none'),
    drawn: (id) => m.all(`[data-pu-marker="${id}"]`).map((e) => number(e.style.left)),
    span: () => [number(el('.pu-workarea').style.left), number(el('.pu-workarea').style.width), number(el('.pu-workarea__shade[data-pu-loop="before"]').style.width), number(el('.pu-workarea__shade[data-pu-loop="after"]').style.left)],
  };
}

/** What is read once a drawing stands (which names step aside, which numbers they cover) has been read. */
export const stood = (): Promise<void> => act(async () => undefined);

export const mark = (id: string, t: number, more: Partial<Marker> = {}): Marker => ({ id, t, name: id.toUpperCase(), ...more });
export const said = (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
export const focused = (): string => {
  const el = dom.document.activeElement;
  return el?.closest('[data-pu-marker]')?.getAttribute('data-pu-marker') ?? el?.className ?? '';
};

type Keys = { ctrlKey?: boolean; shiftKey?: boolean; pointerId?: number; pointerType?: string; y?: number };
/** What each pointer went down on: it moves and lifts there, as a finger does in a browser, and a mouse that drags. */
const pressed = new Map<number, Element>();
const on = (more: Keys): Element | typeof dom => {
  const el = pressed.get(more.pointerId ?? 1);
  return el?.isConnected ? el : dom;
};
const press = (el: Element, x: number, more: Keys & { button?: number }): void => {
  pressed.set(more.pointerId ?? 1, el);
  pointer(el, 'pointerdown', x, { y: 8, ...more });
};
const lift = (x: number, more: Keys): void => {
  const el = on(more);
  pressed.delete(more.pointerId ?? 1);
  pointer(el, 'pointerup', x, { y: 8, ...more });
};
export const down = (el: Element, x: number, more: Keys & { button?: number } = {}): Promise<void> => act(async () => press(el, x, more));
export const move = (x: number, more: Keys = {}): Promise<void> =>
  act(async () => {
    pointer(on(more), 'pointermove', x, { y: 8, ...more });
    runFrame();
  });
export const up = (x: number, more: Keys = {}): Promise<void> => act(async () => lift(x, more));
/** Down and up in one turn of the event loop: no machine is so slow that a hold comes of it. */
export const tap = async (el: Element, x: number, more: Keys = {}): Promise<void> => {
  act(() => press(el, x, more));
  act(() => lift(x, more));
  await act(async () => undefined);
};
/** One press of a key, down and up, on what has the focus. */
export const strike = async (name: string, more: { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean } = {}): Promise<void> => {
  await act(async () => key(dom.document.activeElement!, 'keydown', name, more));
  await act(async () => key(dom.document.activeElement!, 'keyup', name, more));
};

type Box = { left: number; top: number; width: number; height: number };
const seconds = (value: string): number => Number(/\* ([-\d.e]+)\)/.exec(value)?.[1] ?? 0);

/** Boxes for the flags, the grips and the playhead's flag, by what is written on them, as the stylesheet lays them. */
function boxOf(el: HTMLElement): Box | null {
  const flag = el.closest<HTMLElement>('.pu-markers__flag');
  const span = el.closest<HTMLElement>('.pu-workarea');
  if (el.classList.contains('pu-markers') || el.classList.contains('pu-timeline__ruler')) return { left: NAMES, top: 0, width: 760, height: 28 };
  if (el.classList.contains('pu-timeline__flag')) return { left: NAMES + parseFloat(el.style.getPropertyValue('--pu-timeline-at')) - 17, top: 5, width: 34, height: 16 };
  if (flag && el.classList.contains('pu-markers__tab')) {
    const style = (name: string): number => parseFloat(flag.style.getPropertyValue(name)) || 0;
    const off = style('--pu-markers-step') * NUB_PX + style('--pu-markers-aside');
    const room = style('--pu-markers-room') * PPS - off - 2;
    const width = flag.hasAttribute('data-nub') ? NUB_PX - 2 : Math.max(0, Math.min(160, room, 10 + 6 * el.textContent!.length));
    const x = xAt(seconds(flag.style.left));
    return { left: flag.hasAttribute('data-before') ? x - off - width : x + off, top: 2, width, height: flag.hasAttribute('data-nub') && !flag.hasAttribute('data-chosen') ? 10 : 14 };
  }
  if (flag && el.classList.contains('pu-markers__end')) {
    // Under a finger it is taller, and goes on under a name that lies over it.
    const [width, height] = el.closest('[data-density="touch"]') ? [6, 20] : [5, 12];
    return { left: xAt(seconds(flag.style.left)) + style0(flag) * PPS, top: 28 - height, width, height };
  }
  if (!span) return null;
  const [from, to] = [xAt(seconds(span.style.left)), xAt(seconds(span.style.left)) + seconds(span.style.width) * PPS];
  if (el.classList.contains('pu-workarea__foot')) return { left: from, top: 20, width: to - from, height: 8 };
  if (el.classList.contains('pu-workarea__grip')) return { left: el.dataset.end === 'from' ? from - 6 : to, top: 8, width: 6, height: 20 };
  return null;
}
const style0 = (flag: HTMLElement): number => parseFloat(flag.style.getPropertyValue('--pu-markers-long')) || 0;

/** Lays the ruler out until it is told to stop. */
export function laid(): () => void {
  const proto = dom.HTMLElement.prototype as unknown as { getBoundingClientRect: () => DOMRect };
  const before = proto.getBoundingClientRect;
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const box = boxOf(this);
    return box ? ({ ...box, x: box.left, y: box.top, right: box.left + box.width, bottom: box.top + box.height, toJSON() {} } as DOMRect) : before.call(this);
  };
  let owner: object = dom.HTMLElement.prototype;
  while (!Object.getOwnPropertyDescriptor(owner, 'offsetWidth')) owner = Object.getPrototypeOf(owner);
  const had = Object.getOwnPropertyDescriptor(owner, 'offsetWidth')!;
  Object.defineProperty(dom.HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return boxOf(this)?.width ?? had.get!.call(this);
    },
  });
  return () => {
    proto.getBoundingClientRect = before;
    if (owner === dom.HTMLElement.prototype) Object.defineProperty(owner, 'offsetWidth', had);
    else delete (dom.HTMLElement.prototype as unknown as Record<string, unknown>).offsetWidth;
  };
}
