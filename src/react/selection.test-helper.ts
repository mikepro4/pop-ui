// For the tests of SelectionBox and TurnHandle only (named *.test-helper.ts, so a published build leaves it out): a picture
// of three kinds of consumer under any kind of store (consumers.test-helper.ts), looked at at half its size, and what a
// person sees of the box over it.
import { dom } from './dom.test-helper.ts';
import { mount } from './render.test-helper.ts';
import { act, createElement as h, useMemo, useState, type ReactNode } from 'react';
import { outOfGroup, type Box, type Point } from './canvas-math.ts';
import { down, FITTED, FRAME, move, onPage, up, type With } from './canvas.test-helper.ts';
import { CanvasView, type CanvasViewProps } from './canvas-view.ts';
import type { Transform } from './canvas-transform.ts';
import { inHold, newProbe, useConsumer, type Consumer, type Probe } from './consumers.test-helper.ts';
import { createBoxHitTest, type BoxHitOptions, type BoxThing, type HitTest } from './hit-test.ts';
import type { HowChosen } from './press-rules.ts';
import { SelectionBox, type SelectionBoxProps } from './selection-box.ts';
import type { Commit } from './types.ts';

export const box = (x: number, y: number, w = 200, height = 100, turn?: number): Box => ({ x, y, w, h: height, ...(turn === undefined ? {} : { turn }) });

/** Plain boxes, the last on top: two apart, two that overlap, one locked. */
export const BOXES: readonly BoxThing[] = [
  { id: 'ground', box: box(0, 0, 1920, 1080), locked: true, name: 'Background' },
  { id: 'title', box: box(200, 200, 400, 100), name: 'Title' },
  { id: 'photo', box: box(800, 200, 400, 300), name: 'Photo' },
  { id: 'badge', box: box(1100, 400, 200, 200), name: 'Badge' },
  { id: 'dot', box: box(400, 800, 100, 100) },
];

/** Turned things in turned groups, three deep. */
export const NEST: readonly BoxThing[] = (() => {
  const page = box(500, 200, 800, 600, 20);
  const card = outOfGroup(box(50, 60, 400, 300, -35), page);
  const badge = outOfGroup(box(30, 40, 160, 160, 90), card);
  return [
    { id: 'page', box: page, name: 'Page' },
    { id: 'title', box: outOfGroup(box(500, 40, 250, 80), page), parent: 'page', name: 'Title' },
    { id: 'card', box: card, parent: 'page', name: 'Card' },
    { id: 'photo', box: outOfGroup(box(220, 20, 160, 250), card), parent: 'card', name: 'Photo' },
    { id: 'badge', box: badge, parent: 'card', name: 'Badge' },
    { id: 'dot', box: outOfGroup(box(10, 10, 60, 60), badge), parent: 'badge', name: 'Dot' },
    { id: 'ring', box: outOfGroup(box(90, 90, 60, 60, 12), badge), parent: 'badge', name: 'Ring' },
  ];
})();

/** Shapes with holes: a press in the middle of a ring is on what lies under it. */
export function ringsOf(things: readonly BoxThing[], thick = 40): HitTest {
  const boxes = createBoxHitTest(things);
  const isOn = (at: Point, { x, y, w, h: height }: Box, slack: number): boolean => {
    const from = (r: number): number => Math.hypot((at.x - x - w / 2) / Math.max(1, w / 2 + r), (at.y - y - height / 2) / Math.max(1, height / 2 + r));
    return from(slack) <= 1 && from(-thick - slack) >= 1;
  };
  const under = (at: Point, slack = 0): string[] => [...things].reverse().filter((one) => isOn(at, one.box, slack)).map((one) => one.id);
  return { ...boxes, at: (at, _, slack) => under(at, slack)[0] ?? null, under };
}
export const RINGS: readonly BoxThing[] = [
  { id: 'big', box: box(600, 200, 600, 600), name: 'Big' },
  { id: 'small', box: box(1100, 500, 300, 300), name: 'Small' },
];

type Boxes = Readonly<Record<string, Box>>;
export type Shown = Partial<Omit<SelectionBoxProps, 'hit' | 'selected' | 'onSelect'>> & { selected?: readonly string[] };
export type PictureOptions = BoxHitOptions & {
  things?: readonly BoxThing[];
  hit?: (things: readonly BoxThing[]) => HitTest;
  /** What a store makes of a selection: default, it takes it at once. */
  choose?: (ids: string[], take: (ids: readonly string[]) => void) => void | boolean;
  view?: NonNullable<CanvasViewProps['defaultView']>;
  onSpace?: () => void;
  /** The keyboard of the page. Default a Mac's. */
  os?: 'mac' | 'windows';
  /** Drawn in the view beside the box. */
  beside?: ReactNode;
  /** Round the box: a part that gives it something. And round the whole page. */
  round?: (node: ReactNode) => ReactNode;
  wrap?: (node: ReactNode) => ReactNode;
};

/** The true scale the picture is looked at, unless a test says otherwise. */
export const HALF = 0.5;

export type Picture = {
  probe: Probe<Boxes>;
  inputs: Transform[];
  commits: Commit<Transform>[];
  cancels: [gesture: string, back: Transform][];
  chosen: [ids: string[], how: HowChosen][];
  opened: [id: string, at: Point | null][];
  /** How often the page that holds the picture has been drawn. */
  drawn: { page: number };
  selected(): readonly string[];
  /** The application's own changes: another selection, other things, other props. */
  select(ids: readonly string[]): void;
  change(id: string, to: Partial<BoxThing> | null): void;
  show(props: Shown): void;
  boxOf(id: string): Box;
};

export function mountPicture(consumer: Consumer, { selected = [], ...shown }: Shown = {}, options: PictureOptions = {}): Picture {
  const { things = BOXES, hit: hitOf, choose, view = { zoom: HALF / FITTED, x: 0.5, y: 0.5 }, os = 'mac', onSpace = () => {}, beside, round = (node) => node, wrap = (node) => node, ...hitOptions } = options;
  dom.document.documentElement.setAttribute('data-os', os);
  const start: Boxes = Object.fromEntries(things.map((one) => [one.id, one.box]));
  const probe = newProbe<Boxes>(consumer, start);
  const out: Picture = {
    probe,
    inputs: [],
    commits: [],
    cancels: [],
    chosen: [],
    opened: [],
    drawn: { page: 0 },
    selected: () => selected,
    select: () => {},
    change: () => {},
    show: () => {},
    boxOf: (id) => probe.value()[id]!,
  };
  function Page(): ReactNode {
    out.drawn.page += 1;
    const c = useConsumer(probe, (boxes) => Object.fromEntries(Object.entries(boxes).map(([id, one]) => [id, { ...one }])));
    const [ids, setIds] = useState<readonly string[]>(selected);
    const [list, setList] = useState(things);
    const [own, setOwn] = useState<Shown>(shown);
    out.selected = () => ids;
    out.select = (next) => act(() => setIds(next));
    out.show = (next) => act(() => setOwn((was) => ({ ...was, ...next })));
    out.change = (id, to) => act(() => setList((was) => (to ? was.map((one) => (one.id === id ? { ...one, ...to } : one)) : was.filter((one) => one.id !== id))));
    const hit = useMemo(() => {
      const now = list.map((one) => ({ ...one, box: c.value[one.id] ?? one.box }));
      return hitOf ? hitOf(now) : createBoxHitTest(now, hitOptions);
    }, [c.value, list]);
    const all = (transform: Transform): Boxes => ({ ...probe.value(), ...transform.boxes });
    const props: SelectionBoxProps = {
      onOpen: (id, at) => void out.opened.push([id, at]),
      ...own,
      hit,
      selected: ids,
      onSelect(next, how) {
        out.chosen.push([next, how]);
        return choose ? choose(next, setIds) : setIds(next);
      },
      onInput(transform, gesture) {
        out.inputs.push(transform);
        c.onInput(all(transform));
        own.onInput?.(transform, gesture);
      },
      onCommit(commit) {
        out.commits.push(commit);
        return c.onCommit({ ...commit, value: all(commit.value), from: all(commit.from) }) as void;
      },
      onCancel(gesture, back) {
        out.cancels.push([gesture, back]);
        c.onCancel(all(back));
      },
    };
    return inHold(h(CanvasView, { frame: FRAME, defaultView: view, onSpace, label: 'Canvas', children: [h('div', { key: 'round' }, round(h(SelectionBox, props))), h('div', { key: 'beside' }, beside)] }));
  }
  mount(wrap(h(Page)));
  return out;
}

// ---------------------------------------------------------------------------------------------- what a hand does

export const at = (x: number, y: number): Point => ({ x, y });
/** A press at a place of the frame, a frame of the clock at each of the others (and a tick of an application that is
 *  late), and the release at the last. */
export async function pull({ probe }: { probe: Pick<Probe<unknown>, 'tick'> }, places: readonly Point[], { release = true, ...how }: With & { release?: boolean } = {}): Promise<void> {
  const on = places.map((one) => onPage(one));
  await down(on[0]!, how);
  for (const one of on.slice(1)) {
    await move(one, how);
    await act(async () => probe.tick());
  }
  if (release) await up(on.at(-1)!, how);
}
/** Round a point, clockwise, by so many degrees. */
export function round(about: Point, from: Point, degrees: number): Point {
  const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  const [x, y] = [from.x - about.x, from.y - about.y];
  return { x: about.x + x * cos - y * sin, y: about.y + x * sin + y * cos };
}
export const FINGER: With = { pointerId: 7, pointerType: 'touch' };

// ---------------------------------------------------------------------------------------------- what is seen of it

const one = (selector: string): HTMLElement | null => dom.document.querySelector<HTMLElement>(selector);
export const group = (): HTMLElement => one('.pu-selection')!;
/** The box it is drawn round, in the area's pixels, and its turn: a turned one is drawn half a pixel within its edges. */
export function boxSeen(el: HTMLElement = group()): Box | null {
  if (el.hidden) return null;
  const [, x, y, , turn] = /translate\(([-\d.]+)px, ([-\d.]+)px\)( rotate\(([-\d.]+)deg\))?/.exec(el.style.transform) ?? [];
  const within = turn === undefined ? 0 : 0.5;
  return { x: Number(x) - within, y: Number(y) - within, w: parseFloat(el.style.width) + 2 * within, h: parseFloat(el.style.height) + 2 * within, ...(turn === undefined ? {} : { turn: Number(turn) }) };
}
/** The read-out's words; empty while none are shown. */
export const readout = (): string => {
  const el = one('.pu-selection__readout');
  return el && !el.hidden ? (el.textContent ?? '') : '';
};
export const handlesSeen = (): string[] => Array.from(dom.document.querySelectorAll('.pu-selection__handle')).map((el) => el.getAttribute('data-handle')!);
export const linesSeen = (locked = false): number => (one(`.pu-selection__lines${locked ? '[data-locked]' : ':not([data-locked])'} path`)?.getAttribute('d')?.match(/M/g) ?? []).length;
export const focused = (): string => (dom.document.activeElement as HTMLElement | null)?.className ?? '';
