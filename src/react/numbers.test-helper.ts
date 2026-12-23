// For the tests of the numbers in other shapes only (named *.test-helper.ts, so a published build leaves it out):
// Angle, Pair and ValueRange mounted under a consumer (consumers.test-helper.ts), and the gestures a person makes on
// them, on the test file's own clock.
import { dom, drawAt, key, pointer } from './dom.test-helper.ts';
import { frame } from './clock.test-helper.ts';
import { loadSheets } from '../../scripts/styles/css.ts';
import { mountTree } from './render.test-helper.ts';
import { act, createElement as h, type ComponentType, type ReactNode } from 'react';
import { inHold, newProbe, useConsumer, type Consumer, type Probe } from './consumers.test-helper.ts';

const dialSheet = loadSheets().find((sheet) => sheet.file === 'components/dial.css')!;

export type Tree = ReturnType<typeof mountTree>;
export type Keys = { shiftKey?: boolean; altKey?: boolean };

/** The part under a consumer, and how often it was drawn. */
export function mountPart<T, P extends object>(part: ComponentType<P>, consumer: Consumer, start: T, spec: object, round: (part: ReactNode) => ReactNode = (p) => p): { probe: Probe<T>; t: Tree; draws: { count: number } } {
  const probe = newProbe<T>(consumer, start);
  const draws = { count: 0 };
  const Counted = part as unknown as (props: object) => ReactNode;
  function Drawn(props: Record<string, unknown>): ReactNode {
    draws.count += 1;
    return Counted(props);
  }
  function Page(): ReactNode {
    const c = useConsumer(probe, (v) => (Array.isArray(v) ? ([...v] as T) : v));
    return round(h(Drawn, { ...spec, value: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel }));
  }
  const t = mountTree(inHold(h(Page)));
  return { probe, t, draws };
}

export type Point = readonly [x: number, y: number];

/** A press at the first point, a move to each of the others (a frame between), and the release unless told not to. */
export async function drag(el: Element, points: readonly Point[], more: { keys?: readonly Keys[]; release?: boolean; pointerType?: string; pointerId?: number; tick?: () => void } = {}): Promise<void> {
  const { keys = [], release = true, pointerType = 'mouse', pointerId = 1, tick } = more;
  const [first, ...rest] = points;
  await act(async () => pointer(el, 'pointerdown', first![0], { y: first![1], pointerType, pointerId }));
  for (const [i, [x, y]] of rest.entries()) {
    await act(async () => {
      pointer(el, 'pointermove', x, { y, pointerType, pointerId, ...keys[i] });
      await frame();
    });
    await frame();
    if (tick) await act(async () => tick());
  }
  const last = points.at(-1)!;
  if (release) await act(async () => pointer(el, 'pointerup', last[0], { y: last[1], pointerType, pointerId, ...keys.at(-1) }));
}

/** A key pressed, repeated and let go. */
export async function press(el: Element, name: string, repeats = 0, more: Keys = {}, release = true): Promise<void> {
  await act(async () => key(el, 'keydown', name, more));
  for (let i = 0; i < repeats; i += 1) await act(async () => key(el, 'keydown', name, { ...more, repeat: true }));
  if (release) await act(async () => key(el, 'keyup', name, more));
}

export async function twice(el: Element): Promise<void> {
  await act(async () => void el.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
}

export async function escape(): Promise<void> {
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
}

/** The dial of an angle, laid out 20 by 20 at the window's corner: its middle is (10, 10). */
export function dialOf(t: Tree): HTMLElement {
  const el = t.q('.pu-angle__dial');
  drawAt(el, 1, 20, 20);
  return el;
}

/** A point at `degrees` (clockwise from the right) about the dial's middle, 40 px away. */
export function round(degrees: number, away = 40): Point {
  const a = (degrees * Math.PI) / 180;
  return [10 + Math.cos(a) * away, 10 + Math.sin(a) * away];
}

/** The lane of a range, laid out 200 px long at the window's corner. */
export function laneOf(t: Tree): HTMLElement {
  const el = t.q('.pu-range__lane');
  drawAt(el, 1, 200, 24);
  return el;
}

/**
 * How far to the right of the needle a Dial's reset dot stands, in px, by the stylesheet's own rule for the ruler as it
 * is drawn (nothing is laid out here): the scale's place, then the dot's on it.
 */
export function dotFrom(dial: HTMLElement): number {
  const bounded = dial.querySelector('.pu-dial__ruler')!.hasAttribute('data-bounded');
  const rule = bounded ? '.pu-dial__dot' : '.pu-dial__ruler:not([data-bounded]) .pu-dial__dot';
  const block = dialSheet.blocks.find((b) => b.path.at(-1) === rule && b.decls.some((d) => d.prop === 'left'))!;
  const left = block.decls.find((d) => d.prop === 'left')!.value;
  const terms = left
    .replace(/^calc\(|\)$/g, '')
    .replace(/var\((--[\w-]+)\)/g, (_all, name: string) => dial.style.getPropertyValue(name))
    .replace(/px/g, '')
    .replace(/- -/g, '+ ')
    .replace(/\+ -/g, '- ')
    .split(' ');
  let at = Number(terms[0]);
  for (let i = 1; i < terms.length; i += 2) at += (terms[i] === '-' ? -1 : 1) * Number(terms[i + 1]);
  // The dot is 5 px wide. A bounded scale begins at the needle and slides by x; the other is 2,400 px either side.
  return at + 2.5 - (bounded ? Number.parseFloat(dial.style.getPropertyValue('--pu-dial-x')) : 2400);
}
