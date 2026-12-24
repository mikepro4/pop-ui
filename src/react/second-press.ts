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
/** How long after a lift a press is still waited for: its click has come by then (ms). */
export const LIFTED_MS = 300;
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
 * A press that began in that time is stopped to its end, however long it is held and wherever it is let go: nothing hears a
 * click of it.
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
  /** The pointer of a press that was stopped as it began and has not ended; and whether it has lifted. */
  let press: number | null = null;
  let lifted = false;
  /** The time is up: what is left is that press. */
  let over = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const off = (): void => {
    clearTimeout(timer);
    for (const type of STOPPED) view.removeEventListener(type, heard, true);
    view.removeEventListener('pointercancel', heard, true);
  };
  const ended = (): void => {
    clearTimeout(timer);
    press = null;
    lifted = false;
    if (over) off();
  };
  const endIn = (rest: number): void => {
    clearTimeout(timer);
    timer = setTimeout(ended, rest);
  };
  /** Whether a pointer that comes down says that the press that was stopped is over: it has lifted, or its lift was never heard,
   *  for its own pointer comes down again or the first of a new touch does. A second finger beside it says nothing. */
  const isAnew = (at: PointerEvent): boolean => lifted || at.pointerId === press || at.isPrimary;
  const heard = (event: Event): void => {
    const at = event as PointerEvent;
    const { type } = event;
    if (type === 'pointercancel') {
      if (at.pointerId === press) ended();
      return;
    }
    if (over) {
      // Another press is one of its own; and what was under way has ended, heard or not (isAnew).
      if (type === 'pointerdown' && isAnew(at)) off();
      if (type === 'pointerdown' || (type === 'pointerup' && at.pointerId !== press) || (type === 'click' && !byPointer(at))) return;
    }
    if (press !== null) {
      // The last press is over, whether its click came or not.
      if (type === 'pointerdown' && isAnew(at)) ended();
      else if (type === 'pointerup' && at.pointerId === press) {
        lifted = true;
        endIn(LIFTED_MS);
        // Its dblclick, if any, comes with the click.
      } else if (type === 'click' && lifted && byPointer(at)) endIn(0);
    }
    // (Said to go, it is here still: React tries its refs so while an application is developed.)
    if (at.button > 0 || (!stays && button.isConnected) || talk?.isConnected === false) return;
    const there =
      type === 'click' && !byPointer(at)
        ? button.contains(event.target as Node)
        : at.clientX >= box.left && at.clientX <= box.right && at.clientY >= box.top && at.clientY <= box.bottom;
    if (type === 'pointerdown') {
      began = there;
      if (there) {
        clearTimeout(timer);
        press = at.pointerId;
        lifted = false;
      }
    }
    // What is left of a press that was stopped goes with it. (Another finger's lift is its own.)
    const its = press !== null && type !== 'pointerdown' && (type !== 'pointerup' || at.pointerId === press) && (type !== 'click' || byPointer(at));
    if (its || (there && (began || !type.endsWith('up')))) quiet(event);
  };
  for (const type of STOPPED) view.addEventListener(type, heard, true);
  view.addEventListener('pointercancel', heard, true);
  setTimeout(() => {
    over = true;
    if (press === null) off();
  }, ms);
}

/**
 * A drag was given up while its pointer is still down (Esc, or what was dragged has gone): the click its release makes is
 * nobody's, wherever it lands. It is known by its press, not by its place. The next press takes this off, and so does the end
 * of this one, heard or not.
 */
export function guardGivenUp(view: Window, pointerId: number): void {
  const types = ['pointerdown', 'pointerup', 'pointercancel', 'click', 'dblclick'] as const;
  let lifted = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const off = (): void => {
    clearTimeout(timer);
    for (const type of types) view.removeEventListener(type, heard, true);
  };
  const endIn = (rest: number): void => {
    clearTimeout(timer);
    timer = setTimeout(off, rest);
  };
  const heard = (event: Event): void => {
    const at = event as PointerEvent;
    if (event.type === 'pointerdown') {
      // A second finger beside it says nothing of it.
      if (lifted || at.pointerId === pointerId || at.isPrimary) off();
    } else if (event.type === 'pointerup' || event.type === 'pointercancel') {
      if (at.pointerId !== pointerId) return;
      if (event.type === 'pointercancel') return off();
      lifted = true;
      endIn(LIFTED_MS);
    } else if (lifted && byPointer(at)) {
      quiet(event);
      // Its dblclick, if any, comes with it.
      if (event.type === 'click') endIn(0);
    }
  };
  for (const type of types) view.addEventListener(type, heard, true);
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
