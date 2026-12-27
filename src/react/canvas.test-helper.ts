// For the tests of what stands on a picture only (named *.test-helper.ts, so a published build leaves it out): an area
// laid out 1000 by 600 at a place in the window, the look a view gives it (by the arithmetic's own tests), and what a
// hand, two fingers and a wheel do on it, on the test file's own clock.
import { dom, key, pointer, wheel } from './dom.test-helper.ts';
import { frame } from './clock.test-helper.ts';
import { act } from 'react';
import { fitScale, lookOf, toPage, toPixels, type Area, type FramePlace, type Point, type Size } from './canvas-math.ts';
import { FIT, type View } from './frame-view.ts';

export const FRAME: Size = { width: 1920, height: 1080 };
/** The area's place in the window: not its corner, so that a place of the page is never one of the area's. */
export const AREA: Area = { left: 40, top: 20, scaleX: 1, scaleY: 1, width: 1000, height: 600 };

/** Every CanvasView's area, and CanvasRulers' own, is laid out as told, drawn at its scale. Change `now` and call the resize observer for another.
 *  `asked` counts how often its place was measured. */
export function layArea(now: Area = { ...AREA }): { now: Area; asked: number; undo(): void } {
  const proto = dom.HTMLElement.prototype as unknown as { getBoundingClientRect: () => DOMRect };
  const before = proto.getBoundingClientRect;
  const mine = (el: Element): boolean => ['pu-canvas', 'pu-canvas-rulers'].some((name) => el.classList?.contains(name));
  proto.getBoundingClientRect = function (this: HTMLElement) {
    if (!mine(this)) return before.call(this);
    laid.asked += 1;
    const { left, top, width, height, scaleX, scaleY } = now;
    const [w, h] = [width * scaleX, height * scaleY];
    return { left, top, x: left, y: top, width: w, height: h, right: left + w, bottom: top + h, toJSON() {} } as DOMRect;
  };
  const undo: (() => void)[] = [() => (proto.getBoundingClientRect = before)];
  for (const [name, side] of [['offsetWidth', 'width'], ['offsetHeight', 'height']] as const) {
    let owner: object | null = dom.HTMLElement.prototype;
    while (owner && !Object.getOwnPropertyDescriptor(owner, name)) owner = Object.getPrototypeOf(owner);
    const had = owner ? Object.getOwnPropertyDescriptor(owner, name) : undefined;
    Object.defineProperty(dom.HTMLElement.prototype, name, {
      configurable: true,
      get(this: HTMLElement) {
        return mine(this) ? Math.round(now[side]) : had?.get ? had.get.call(this) : 0;
      },
    });
    undo.push(() => {
      if (owner === dom.HTMLElement.prototype && had) Object.defineProperty(dom.HTMLElement.prototype, name, had);
      else delete (dom.HTMLElement.prototype as unknown as Record<string, unknown>)[name];
    });
  }
  const laid = { now, asked: 0, undo: () => undo.forEach((back) => back()) };
  return laid;
}

export const areaOf = (host: ParentNode = dom.document): HTMLElement => host.querySelector<HTMLElement>('.pu-canvas')!;

/** Where the picture is drawn now, as the area says it in its variables. */
export function drawnAt(area: HTMLElement = areaOf()): FramePlace {
  const read = (name: string): number => parseFloat(area.style.getPropertyValue(name));
  return { scale: read('--pu-view-zoom'), x: read('--pu-view-x'), y: read('--pu-view-y') };
}

/** Where a view would draw the frame. */
export const lookFor = (view: View = FIT, frameSize: Size = FRAME, area: Size = AREA): FramePlace => lookOf(view, frameSize, area);
export const FITTED = fitScale(FRAME, AREA);

/** A point of the frame in the page's pixels, as it is drawn now. */
export const onPage = (at: Point, area: Area = AREA, look: FramePlace = drawnAt()): Point => toPage(toPixels(at, look), area);

export type Keys = { shiftKey?: boolean; altKey?: boolean; metaKey?: boolean; ctrlKey?: boolean };
export type With = Keys & { pointerId?: number; pointerType?: string; button?: number; buttons?: number };

export const down = (at: Point, more: With = {}, target: Element = areaOf()): Promise<void> => act(async () => pointer(target, 'pointerdown', at.x, { y: at.y, ...more }));
export const up = (at: Point, more: With = {}, target: Element = areaOf()): Promise<void> => act(async () => pointer(target, 'pointerup', at.x, { y: at.y, ...more }));
/** The pointer goes there, and a frame passes. */
export async function move(at: Point, more: With = {}, target: Element = areaOf()): Promise<void> {
  await act(async () => pointer(target, 'pointermove', at.x, { y: at.y, ...more }));
  await frame();
}
/** The mouse comes to rest there, no button down. */
export const rest = (at: Point, more: With = {}): Promise<void> => move(at, { buttons: 0, ...more });
/** A press, a frame at each of the places after it, and the release at the last. */
export async function drag(places: readonly Point[], more: With = {}, release = true): Promise<void> {
  await down(places[0]!, more);
  for (const at of places.slice(1)) await move(at, more);
  if (release) await up(places.at(-1)!, more);
}
export async function click(at: Point, more: With = {}): Promise<void> {
  await down(at, more);
  await up(at, more);
}
export async function press(target: Element, name: string, more: Keys & { code?: string } = {}, release = true): Promise<void> {
  await act(async () => key(target, 'keydown', name, more));
  if (release) await act(async () => key(target, 'keyup', name, more));
}
/** A key an input method is still at work on, told both ways browsers have; true when nobody took it. */
export const composed = (target: Element, name: string, keys: Keys = {}): boolean =>
  [{ isComposing: true }, { keyCode: 229 }].every((how) => {
    const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, ...keys });
    for (const [flag, value] of Object.entries(how)) Object.defineProperty(event, flag, { value });
    act(() => void target.dispatchEvent(event));
    return !event.defaultPrevented;
  });
export const turnWheel = (more: Keys & { deltaX?: number; deltaY?: number; x?: number; y?: number; deltaMode?: number }): WheelEvent => {
  let event: WheelEvent;
  act(() => void (event = wheel(areaOf(), more)));
  return event!;
};
/** Two fingers down at two places, each going to its next in one frame, and both lifted. */
export async function fingers(places: readonly (readonly [Point, Point])[], more: { lift?: boolean; ids?: readonly [number, number] } = {}): Promise<void> {
  const { lift = true, ids = [11, 12] } = more;
  const [first, ...rest$] = places;
  for (const i of [0, 1] as const) await down(first![i], { pointerId: ids[i], pointerType: 'touch' });
  for (const pair of rest$) {
    await act(async () => {
      for (const i of [0, 1] as const) pointer(areaOf(), 'pointermove', pair[i].x, { y: pair[i].y, pointerId: ids[i], pointerType: 'touch' });
    });
    await frame();
  }
  if (lift) for (const i of [0, 1] as const) await up(places.at(-1)![i], { pointerId: ids[i], pointerType: 'touch' });
}

/** What the page's live region says now. */
export const said = (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
