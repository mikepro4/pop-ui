'use client';
// What is typed and not yet kept, and the one rule by which a press elsewhere keeps it.
//
// A field keeps what is typed in it as the keyboard leaves it: it hears its own blur. A press does not always take the
// keyboard. A page may hold it where it is (a toolbar or a picture that prevents the default of a mousedown), a finger's
// drag never moves it, and a tap where Safari on iOS finds nothing to click makes no mouse event at all. So a typing is
// listed here from its first letter to its end, and a press on anything that is not its own keeps it:
//
// - a mouse's as it lifts, or as it travels with its button down: before what was pressed hears either. A browser that
//   moves the focus has moved it by then, and the field has kept its text by itself, as ever: nothing is left to do.
// - a finger's (or a pen's) at the mouseup the browser makes for its tap, before the click. Not at the lift: what is
//   drawn again then could take what was tapped from under the click the browser is about to make. With no mouse events
//   (a page may prevent them), at the click itself; with no click, CLICK_WAIT after the lift, or at the next press or key
//   if that is sooner; as it lifts if it has dragged something. A scroll keeps nothing: the browser cancels its pointer.
// - a right click at its contextmenu, before any menu is made for it.
// - whatever takes a press before that asks for it first (keepTyped): a drag of ours, a hold, a tap heard as it lifts. The
//   text is kept and drawn, and what follows begins from it.
// - a screen reader's click, which has no press, by where it lands. A script's is nobody's, and keeps nothing.
//
// What stands over every layer (a toast) is no other place of the page: a press on it keeps nothing by itself, and what it
// does asks for what is typed when that is right (toast.ts).
// A key of the application's that runs a command (useKeys) keeps all of it, before it runs (keepAllTyped).
//
// The field goes on with the keyboard wherever the browser leaves it, and what is typed next is another typing. A word an
// input method is building is never cut: a text asked for in the middle of one is kept as the word ends.
//
// What a Dial goes on with by itself (dial.ts) is listed here too, for whatever asks with no press and no key: the
// system's Back, and an application that is about to act by itself (keepEdits). The Dial hears the next press and the next
// key itself, as they begin.
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { OVER_LAYERS } from './layers.ts';
import { byPointer } from './lift-guard.ts';

/** What is typed in a field, from its first letter until it is kept or put back. */
export type Typing = {
  /** Keeps it, as leaving its field does. */
  keep(): void;
  /** Whether an element is the typing's own (its field, its unit, its menu): a press there goes on with it. */
  holds(at: Element): boolean;
  /** It is no text, and goes on by itself (dial.ts): it waits for no word of an input method's. */
  runs?: true;
};

/** How long after a finger's lift its click may come (ms): a phone may first wait 350 ms for a second tap. */
export const CLICK_WAIT = 400;
/** How far from its press a pointer is dragging (px on the screen): a mouse, and a finger, whose tap may stray. */
const SLOP = { mouse: 3, finger: 16 };

type Press = {
  id: number;
  kind: keyof typeof SLOP;
  x: number;
  y: number;
  /** What it landed outside of. */
  readonly left: readonly Typing[];
  /** A drag of ours has it, and asks for what is typed as it begins. */
  drags: boolean;
  /** Lifted, its click still to come. */
  wait: ReturnType<typeof setTimeout> | undefined;
};

type Page = {
  typings: Set<Typing>;
  press: Press | null;
  /** An input method is building a word, and what is to be kept as it ends. */
  building: boolean;
  after: readonly Typing[];
  stop(): void;
};

const pages = new WeakMap<Window, Page>();

/** What an event landed on, inside a shadow root too; null for the page itself. */
function landed(event: Event): Element | null {
  const node = event.composedPath()[0] as Partial<Element> | undefined;
  return typeof node?.closest === 'function' ? (node as Element) : null;
}

/** Whether a press is on a scrollbar, beside the content of what scrolls. */
function onScrollbar(at: Element | null, event: MouseEvent): boolean {
  if (!at || (at.scrollHeight <= at.clientHeight && at.scrollWidth <= at.clientWidth)) return false;
  const page = at === at.ownerDocument.documentElement;
  // Content may be larger where nothing scrolls: a word cut short, a badge that hangs over, an inline element (0 by 0).
  const style = at.ownerDocument.defaultView?.getComputedStyle(at);
  if (!page && !/auto|scroll/.test(`${style?.overflowX} ${style?.overflowY}`)) return false;
  const [x, y] = page ? [event.clientX, event.clientY] : [event.offsetX, event.offsetY];
  return x < 0 || y < 0 || x >= at.clientWidth || y >= at.clientHeight;
}

/** The typings that `at` is outside of. */
const outside = (page: Page, at: Element | null): Typing[] => (at?.closest(`[${OVER_LAYERS}]`) ? [] : [...page.typings].filter((typing) => !at || !typing.holds(at)));

/** Keeps those still going on, each drawn before anything else is heard: what was pressed then reads what was kept. */
function keep(page: Page, left: readonly Typing[]): void {
  for (const typing of left) {
    if (page.building && !typing.runs) page.after = [...page.after, typing];
    else if (page.typings.has(typing)) flushSync(typing.keep);
  }
}

/**
 * Does `act` while the click of a checkbox or a radio is heard. The browser has turned the box before anyone hears it;
 * drawn again meanwhile it stands as it did, and React, which watches what is written to it, would find nothing changed.
 * So the browser's turn is put back, past that watch.
 */
function turned(at: Element | null, act: () => void): void {
  const box = at as HTMLInputElement | null;
  const checked = box?.checked;
  act();
  if (box && box.checked !== checked) Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), 'checked')?.set?.call(box, checked);
}

/** Listens to a window, for as long as something is typed on its page. */
function hear(view: Window): Page {
  const page: Page = { typings: new Set(), press: null, building: false, after: [], stop: () => {} };
  /** The press is over as one, or has become a drag. */
  const finish = (): void => {
    const p = page.press;
    if (!p) return;
    clearTimeout(p.wait);
    p.wait = undefined;
    keep(page, p.left);
  };
  /** The press before made no click, and what comes now is another act. */
  const settle = (): void => {
    if (page.press?.wait !== undefined) finish();
  };
  const far = (p: Press, event: MouseEvent): boolean => Math.hypot(event.clientX - p.x, event.clientY - p.y) > SLOP[p.kind];
  const heard: Record<string, (event: never) => void> = {
    pointerdown(event: PointerEvent) {
      settle();
      const at = landed(event);
      const kind = event.pointerType === 'touch' || event.pointerType === 'pen' ? 'finger' : 'mouse';
      page.press = { id: event.pointerId, kind, x: event.clientX, y: event.clientY, left: onScrollbar(at, event) ? [] : outside(page, at), drags: false, wait: undefined };
    },
    pointermove(event: PointerEvent) {
      const p = page.press;
      if (p?.kind === 'mouse' && !p.drags && event.pointerId === p.id && event.buttons && far(p, event)) finish();
    },
    pointerup(event: PointerEvent) {
      const p = page.press;
      if (event.pointerId !== p?.id || !p.left.length) return;
      if (p.kind === 'mouse' || far(p, event)) finish();
      else p.wait = setTimeout(finish, CLICK_WAIT);
    },
    pointercancel(event: PointerEvent) {
      if (page.press?.id === event.pointerId) page.press = null;
    },
    mouseup: finish,
    contextmenu: finish,
    click(event: MouseEvent) {
      const at = landed(event);
      // A script's own click is nobody's press, unless a page makes it of a tap whose click has not come.
      if (!event.isTrusted) {
        turned(at, settle);
        return;
      }
      // The press says what it left: a selection begun in the field and let go outside it makes a click there too. A
      // click that no press made (a screen reader's) says it by where it lands.
      turned(at, page.press && byPointer(event) ? finish : () => keep(page, outside(page, at)));
      page.press = null;
    },
    keydown: settle,
    compositionstart() {
      page.building = true;
    },
    compositionend() {
      const { after } = page;
      page.building = false;
      page.after = [];
      keep(page, after);
    },
  };
  for (const [type, listener] of Object.entries(heard)) view.addEventListener(type, listener as EventListener, true);
  page.stop = () => {
    clearTimeout(page.press?.wait);
    for (const [type, listener] of Object.entries(heard)) view.removeEventListener(type, listener as EventListener, true);
    pages.delete(view);
  };
  pages.set(view, page);
  return page;
}

/**
 * Lists a field's typing: `begin` at each change of its text (`building`: an input method is still at the word), `end`
 * once it is kept or put back. Nothing is listened to while nothing is typed.
 */
export function useTyping(typing: Typing): { begin(field: Element | null, building?: boolean): void; end(): void } {
  const latest = useRef(typing);
  latest.current = typing;
  const [kit] = useState(() => {
    const own: Typing = { ...typing, keep: () => latest.current.keep(), holds: (at) => latest.current.holds(at) };
    let page: Page | undefined;
    return {
      begin(field: Element | null, building = false): void {
        const view = field?.ownerDocument.defaultView;
        if (!view) return;
        page ??= pages.get(view) ?? hear(view);
        page.typings.add(own);
        page.building ||= building;
      },
      end(): void {
        page?.typings.delete(own);
        if (!page?.typings.size) page?.stop();
        page = undefined;
      },
    };
  });
  useEffect(() => kit.end, [kit]);
  return kit;
}

/**
 * The press that is down does nothing after all (a finger that finds nothing to drag, two that move a view): like a scroll,
 * it leaves what is typed as it is. For a part that keeps its touches from the browser, which then cancels no pointer.
 */
export function leaveTyped(view: Window): void {
  const page = pages.get(view);
  if (page) page.press = null;
}

/** A drag of ours has heard the press: it asks for what is typed as it begins, else the press's own end keeps it. */
export function dragHasPress(view: Window): void {
  const press = pages.get(view)?.press;
  if (press) press.drags = true;
}

/**
 * Something is about to act at `at` before the press on it has ended: what is typed anywhere else is kept, and drawn, by
 * the time this returns. Read what it may have changed (a value, a selection, a callback) after it. `at` is what was
 * pressed, never what holds it: a field may stand in there, and a press in that field goes on with its typing.
 */
export function keepTyped(at: Element | null): void {
  const view = at?.ownerDocument.defaultView;
  const page = view && pages.get(view);
  if (page) keep(page, outside(page, at));
}

/** The same for a key, which is pressed on nothing: whatever is typed in a page is kept, and drawn. */
export function keepAllTyped(doc: Document): void {
  const page = doc.defaultView && pages.get(doc.defaultView);
  if (page) keep(page, outside(page, null));
}

/**
 * Keeps what a person has done on a page and no press or key has ended yet, each as its one commit: what is typed in a
 * field, and what a `Dial` goes on with by itself (a scale let go with speed, a run of minus and plus). It is told and drawn
 * by the time this returns. What a hand still holds goes on, and a word an input method is building is kept as it ends.
 *
 * The next press on anything else does as much, and for a `Dial` the next key, where the part hears it before your page has
 * acted. Call this first where your page acts with neither (a timer, somebody else's change, an assistant's act), hears a
 * press sooner than the part does (a listener of its own on the window), or acts on a key it hears itself (a ⌘ S that saves:
 * of all keys, only the field's own and one that runs a command of `useKeys` keep what is typed); then choose, remove, close
 * or save. What your own variables hold is still from the last drawing: set your state from what it is by then,
 * `setAll((all) => …)`.
 *
 * Call it in an event's handler, React's too, or in a timer; not in a render, nor in an effect, where React draws nothing:
 * there it is told, and drawn only once the effects are over. With nothing going on, and with no document (on a server), it
 * does nothing.
 */
export function keepEdits(page: Document | undefined = typeof document === 'undefined' ? undefined : document): void {
  if (page) keepAllTyped(page);
}
