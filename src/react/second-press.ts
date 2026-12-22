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
const STOPPED = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick'] as const;

const armed = new WeakMap<Window, () => void>();

const quiet = (event: Event): void => {
  event.preventDefault();
  event.stopImmediatePropagation();
};

/** After a click that a pointer made: stops the quick presses that follow it in the same place. */
export function guardSecondPress(first: MouseEvent): void {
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
    timer = setTimeout(off, SECOND_MS);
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

/** The keydown of a button that acts, in the capture phase: ↵ held presses it once, and its repeats press neither it nor
 *  what focus goes to after it. */
export function pressOnce(event: { key: string; repeat: boolean; nativeEvent: KeyboardEvent; preventDefault(): void }): void {
  if (event.key !== 'Enter') return;
  if (event.repeat) event.preventDefault();
  else guardHeldKey(event.nativeEvent);
}

/** After a press of a key that acted: stops its repeats until it is released. */
export function guardHeldKey(first: KeyboardEvent): void {
  const view = (first.target as Node | null)?.ownerDocument?.defaultView;
  if (!view) return;
  const off = (): void => {
    view.removeEventListener('keydown', down, true);
    view.removeEventListener('keyup', up, true);
    view.removeEventListener('blur', off);
  };
  const down = (event: KeyboardEvent): void => {
    if (event === first) return;
    if (event.key === first.key && event.repeat) quiet(event);
    else if (event.key === first.key) off();
  };
  const up = (event: KeyboardEvent): void => {
    if (event.key === first.key) off();
  };
  view.addEventListener('keydown', down, true);
  view.addEventListener('keyup', up, true);
  view.addEventListener('blur', off);
}
