// For the tests of Focus only (named *.test-helper.ts, so a published build leaves it out): Focus under a consumer
// (consumers.test-helper.ts), its picture laid out 400 by 250, and the gestures a person makes on it, on the test
// file's own clock.
import { key, pointer } from './dom.test-helper.ts';
import { frame } from './clock.test-helper.ts';
import { mountTree, sizeAll } from './render.test-helper.ts';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { inHold, newProbe, useConsumer, type Consumer, type Probe } from './consumers.test-helper.ts';
import { Focus, type FocusProps, type FocusValue } from './focus-point.ts';

export const RATIO = 1.6;
export const START: FocusValue = { x: 0.5, y: 0.5, crop: { left: 0.2, top: 0.2, right: 0.8, bottom: 0.8 } };

export function lay(width = 400, height = 250): () => void {
  return sizeAll('pu-frame__picture', width, height);
}

const copy = (v: FocusValue): FocusValue => ({ ...v, ...(v.crop ? { crop: { ...v.crop } } : {}) });

export function mountFocus(consumer: Consumer, start: FocusValue = START, more: Partial<FocusProps> = {}) {
  const probe: Probe<FocusValue> = newProbe<FocusValue>(consumer, start);
  const draws = { picture: 0 };
  let set: (p: Partial<FocusProps>) => void = () => {};
  function Page(): ReactNode {
    const c = useConsumer(probe, copy);
    const [own, setOwn] = useOwn(more);
    set = setOwn;
    return h(Focus, { picture: () => ((draws.picture += 1), null), ratio: RATIO, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel, ...own, value: c.value });
  }
  const t = mountTree(inHold(h(Page)));
  const all = (selector: string): HTMLElement[] => Array.from(t.host.querySelectorAll<HTMLElement>(selector));
  return {
    probe,
    t,
    draws,
    set: (p: Partial<FocusProps>) => act(() => set(p)),
    point: () => t.q('.pu-handle[data-kind="point"]'),
    /** left-top, right-top, right-bottom, left-bottom. */
    corner: (i: number) => all('.pu-handle[data-kind="shape"]')[i]!,
    body: () => t.q('.pu-focuspoint__body'),
    root: () => t.q('.pu-focuspoint'),
    /** X, Y, L, R, T, B. */
    field: (i: number) => all('input')[i] as HTMLInputElement,
    letter: (i: number) => all('.pu-value__prefix')[i]!,
  };
}

function useOwn(first: Partial<FocusProps>): [Partial<FocusProps>, (p: Partial<FocusProps>) => void] {
  const [own, setOwn] = useState(first);
  return [own, (p) => setOwn((o) => ({ ...o, ...p }))];
}

type At = readonly [x: number, y: number];
type More = { shiftKey?: boolean; pointerId?: number; pointerType?: string };

export const down = (el: Element, [x, y]: At, more: More = {}): Promise<void> => act(async () => pointer(el, 'pointerdown', x, { y, ...more }));
export const up = (el: Element, [x, y]: At, more: More = {}): Promise<void> => act(async () => pointer(el, 'pointerup', x, { y, ...more }));
export async function move(el: Element, [x, y]: At, more: More = {}): Promise<void> {
  await act(async () => {
    pointer(el, 'pointermove', x, { y, ...more });
    await frame();
  });
}
/** A press at the first place, a move to each of the others (a frame and a tick of the consumer between), the release. */
export async function drag(el: Element, places: readonly At[], more: More & { tick?: () => void; release?: boolean } = {}): Promise<void> {
  const { tick, release = true, ...with$ } = more;
  await down(el, places[0]!, with$);
  for (const at of places.slice(1)) {
    await move(el, at, with$);
    if (tick) await act(async () => tick());
  }
  if (release) await up(el, places.at(-1)!, with$);
}
export async function press(el: Element, name: string, repeats = 0, more: { shiftKey?: boolean; altKey?: boolean } = {}, release = true): Promise<void> {
  await act(async () => key(el, 'keydown', name, more));
  for (let i = 0; i < repeats; i += 1) await act(async () => key(el, 'keydown', name, { ...more, repeat: true }));
  if (release) await act(async () => key(el, 'keyup', name, more));
}
