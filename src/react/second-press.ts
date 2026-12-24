'use client';
// The second press of a double press. A press that adds a thing (or opens another place) often changes what is under the
// pointer at once: the browser closes, and the second press of a person who presses twice would land on the page that
// was under it. After such a press this guard stops the presses that follow it in the same place while they come
// quickly, wherever they land; the first press elsewhere, or a rest of half a second, takes it off. A key held down is
// the same: ↵ that added a thing goes on repeating, and its repeats would press what focus went back to.
import { byPointer } from './lift-guard.ts';

/** The rest after which a press is one of its own (ms): a double press as systems count it. */
export const SECOND_MS = 500;
/** How far from the first press the second may land and still be its second (px). */
const NEAR = 12;
/** A press this soon after a thing came, or moved, was on its way to what stood there before (ms). */
export const IN_FLIGHT_MS = 350;
const STOPPED = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick'] as const;

const armed = new WeakMap<Window, () => void>();

const quiet = (event: Event): void => {
  event.preventDefault();
  event.stopImmediatePropagation();
};

/** After a click that a pointer made: stops the quick presses that follow it in the same place. `ms`: how soon after the last
 *  one is still one of them, less where a hand goes on in one place by right. */
export function guardSecondPress(first: MouseEvent, ms = SECOND_MS): void {
  const view = (first.target as Node | null)?.ownerDocument?.defaultView;
  const { clientX: x, clientY: y } = first;
  // A click made by a script names no place, and nothing comes quickly after it by hand.
  if (!view || !byPointer(first) || (x === 0 && y === 0)) return;
  armed.get(view)?.();
  let timer: ReturnType<typeof setTimeout>;
  const off = (): void => {
    clearTimeout(timer);
    for (const type of STOPPED) view.removeEventListener(type, heard, true);
    armed.delete(view);
  };
  const rest = (): void => {
    clearTimeout(timer);
    timer = setTimeout(off, ms);
  };
  const heard = (event: Event): void => {
    // The very click that armed it is still on its way (its dblclick, if any, comes with the second).
    if (event === first) return;
    const at = event as MouseEvent;
    // The keyboard's click, or a press somewhere else: a person's own.
    if (at.button > 0 || (event.type === 'click' && !byPointer(at))) return;
    if (Math.hypot(at.clientX - x, at.clientY - y) > NEAR) {
      if (event.type === 'pointerdown') off();
      return;
    }
    quiet(event);
    // A third press as quick as the second is one of the same burst.
    if (event.type === 'click') rest();
  };
  for (const type of STOPPED) view.addEventListener(type, heard, true);
  armed.set(view, off);
  rest();
}

/**
 * What acts goes by itself, or does another thing from now on: Stop, as the work it would stop has ended. A press that was
 * on its way to it is not one on what stands in its place then, so that place takes none for half a second (`ms`). With `stays`
 * the button is still there, and a press of it by a key or by a screen reader was meant for what it was, too.
 *
 * What began elsewhere hears that it is let go of there (a drag of the page's own). With the whole talk gone the place is
 * another, and nobody was on the way to Stop in it.
 *
 * To be called while it has its place: for what goes, before it is taken off the page (`quietAsItGoes`).
 */
export function guardPlace(button: Element, stays = false, ms = SECOND_MS): void {
  const view = button.ownerDocument.defaultView;
  const box = button.getBoundingClientRect();
  if (!view || !box.width) return;
  const talk = button.closest('.pu-talk');
  /** Whether the press that goes on began there. */
  let began = false;
  const heard = (event: Event): void => {
    const at = event as MouseEvent;
    // (Said to go, it is here still: React tries its refs so while an application is developed.)
    if (at.button > 0 || (!stays && button.isConnected) || talk?.isConnected === false) return;
    const there =
      event.type === 'click' && !byPointer(at)
        ? button.contains(event.target as Node)
        : at.clientX >= box.left && at.clientX <= box.right && at.clientY >= box.top && at.clientY <= box.bottom;
    if (event.type === 'pointerdown') began = there;
    if (there && (began || !event.type.endsWith('up'))) quiet(event);
  };
  for (const type of STOPPED) view.addEventListener(type, heard, true);
  setTimeout(() => {
    for (const type of STOPPED) view.removeEventListener(type, heard, true);
  }, ms);
}

/** The ref of what acts and may go by itself. */
export const quietAsItGoes = (element: Element | null): (() => void) => () => guardPlace(element!);

/** The keydown of a button that acts, in the capture phase: ↵ held presses it once, and its repeats press neither it nor
 *  what focus goes to after it. */
export function pressOnce(event: { key: string; repeat: boolean; nativeEvent: KeyboardEvent; preventDefault(): void }): void {
  if (event.key !== 'Enter') return;
  if (event.repeat) event.preventDefault();
  else guardHeldKey(event.nativeEvent);
}

/** After a press of a key that acted: stops its repeats until it is released. `typed`: what it types is stopped too. It acted
 *  at its keydown, and its letter, or its press of a button, would land on what has the focus by now. */
export function guardHeldKey(first: KeyboardEvent, typed = false): void {
  const view = (first.target as Node | null)?.ownerDocument?.defaultView;
  if (!view) return;
  const off = (): void => {
    view.removeEventListener('keydown', down, true);
    view.removeEventListener('keypress', type, true);
    view.removeEventListener('keyup', up, true);
    view.removeEventListener('blur', off);
  };
  const down = (event: KeyboardEvent): void => {
    if (event === first) return;
    if (event.key === first.key && event.repeat) quiet(event);
    else if (event.key === first.key) off();
  };
  const type = (event: KeyboardEvent): void => {
    if (event.key === first.key) quiet(event);
  };
  const up = (event: KeyboardEvent): void => {
    if (event.key === first.key) off();
  };
  view.addEventListener('keydown', down, true);
  if (typed) view.addEventListener('keypress', type, true);
  view.addEventListener('keyup', up, true);
  view.addEventListener('blur', off);
}
