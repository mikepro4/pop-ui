'use client';
// Where the toasts stand: at the window's foot, over what the application keeps there (a dock, a tab bar), and raised over
// whatever is being worked on that they would cover: the keyboard, an open sheet or menu, a dialog's buttons, the field
// that is typed in.
import { layersIn } from './layers.ts';
import { typedFieldAt } from './menu-host.ts';
import { MOST } from './toast-stack.ts';

/** The room between the toasts and what they are raised over (px). */
const CLEAR = 8;

/** What a thing takes of the window's height. */
export type Band = { top: number; bottom: number };

/**
 * How far a stack `tall` px high is raised from its own foot, so that it covers none of `things` and stays under `top`:
 * to the lowest place that does. Null when there is none.
 */
export function liftOver(foot: number, tall: number, top: number, things: readonly Band[]): number | null {
  const places = [foot, ...things.map((thing) => thing.top - CLEAR)].filter((at) => at <= foot && at - tall >= top).sort((a, b) => b - a);
  const clear = places.find((at) => !things.some((thing) => at - tall < thing.bottom && at > thing.top));
  return clear === undefined ? null : foot - clear;
}

/** The part of a layer that is seen: a sheet's and a dialog's stand in an element with their scrim. */
const seen = (surface: HTMLElement): HTMLElement => surface.querySelector<HTMLElement>(':scope > :is(.pu-sheet, .pu-dialog)') ?? surface;

/** What an open layer draws, to be watched as it changes size. */
export const layersSeen = (doc: Document): HTMLElement[] => layersIn(doc).map(({ surface }) => seen(surface));

/** From where a point of a layer is drawn now to where it will be once that has come to rest: a sheet on its way up as
 *  risen, a dialog still opening as grown. Its place in the layout knows nothing of either. */
function restOf(surface: HTMLElement): (y: number) => number {
  const { top, height } = surface.getBoundingClientRect();
  let rests = 0;
  for (let el: Element | null = surface; el; el = (el as HTMLElement).offsetParent) rests += (el as HTMLElement).offsetTop;
  const grown = height / surface.offsetHeight || 1;
  return (y) => rests + (y - top) / grown;
}

/** Of toasts that are not all of one height (a second line of words): how far each stands from the foot, written on it, the
 *  newest under the others, and how tall they are together. `moved` hears of one that stands elsewhere than it did. */
export function stackUp(region: HTMLElement, list: HTMLElement, moved: (line: HTMLElement) => void): void {
  const lines = Array.from(list.children) as HTMLElement[];
  const under = '--pu-toast-under';
  const whole = '--pu-toasts-tall';
  if (!region.dataset.lines && !lines.some((line) => 'text' in line.dataset)) {
    if (!list.style.getPropertyValue(whole)) return;
    for (const el of [list, ...lines]) for (const name of [under, whole]) el.style.removeProperty(name);
    return;
  }
  const gap = parseFloat(region.ownerDocument.defaultView?.getComputedStyle(region).getPropertyValue('--pu-toast-gap') ?? '') || CLEAR;
  let at = 0;
  const put = (line: HTMLElement): void => {
    const had = line.style.getPropertyValue(under);
    if (had === `${at}px`) return;
    line.style.setProperty(under, `${at}px`);
    if (had) moved(line);
  };
  for (const line of lines.filter((el) => el.dataset.state === 'open').reverse()) {
    put(line);
    at += line.offsetHeight + gap;
  }
  list.style.setProperty(whole, `${Math.max(0, at - gap)}px`);
  // One that a newer one sent away goes up over them all.
  for (const line of lines) if (line.dataset.state === 'closed' && Number(line.style.getPropertyValue('--pu-toast-place')) >= MOST) put(line);
}

/** Raises `list`, the stack drawn in `region` at the window's foot, and says whether it moved. */
export function standClear(region: HTMLElement, list: HTMLElement): boolean {
  const doc = region.ownerDocument;
  const view = doc.defaultView;
  const lines = Array.from(list.children).map((line) => line.getBoundingClientRect());
  if (!view || !lines.length) return false;
  const left = Math.min(...lines.map((line) => line.left));
  const right = Math.max(...lines.map((line) => line.right));
  const open = layersSeen(doc);
  /** What `el` covers in the toasts' column, once the surface it is on, or in, has come to rest. */
  const bandOf = (el: Element | null): Band[] => {
    const box = el?.getBoundingClientRect();
    if (!el || !box || box.height <= 0 || box.right <= left || box.left >= right) return [];
    const surface = open.findLast((layer) => layer.contains(el));
    const rest = surface ? restOf(surface) : (y: number): number => y;
    return [{ top: rest(box.top), bottom: rest(box.bottom) }];
  };
  const eye = view.visualViewport;
  const keyboard: Band[] = eye ? [{ top: eye.offsetTop + eye.height, bottom: Infinity }] : [];
  const typed = [...keyboard, ...bandOf(typedFieldAt(doc.activeElement))];
  const foot = region.getBoundingClientRect().bottom;
  const top = (eye?.offsetTop ?? 0) + (parseFloat(view.getComputedStyle(region).scrollMarginTop) || 0) + CLEAR;
  const lift = (things: readonly Band[]): number | null => liftOver(foot, list.offsetHeight, top, things);
  const raised =
    lift([...typed, ...open.flatMap(bandOf)]) ??
    // No room beside a surface as tall as the window: over what it holds, but never over its buttons.
    lift([...typed, ...open.flatMap((el) => bandOf(el.querySelector('.pu-dialog__foot')))]) ??
    lift(keyboard) ??
    0;
  const to = `${Math.round(raised)}px`;
  if (region.style.getPropertyValue('--pu-toast-lift') === to) return false;
  region.style.setProperty('--pu-toast-lift', to);
  return true;
}
