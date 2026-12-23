'use client';
// A drag measured in the element's own pixels at whatever scale it is drawn, with a slop before it starts, the
// pointer captured once it has, ⇧ ⌥ ⌃ ⌘ read on every move, Esc and a lost pointer as a cancel, and the moves handed
// over at most once a frame, outside React. useValue's scrub and track run on it; under touch, `afterHold` makes it
// wait for a long press (useLongPress with onLift) to lift the thing first.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { nextGesture } from './gesture.ts';
import { forgetAnswer, holdAt, markDragging, wasAnswered } from './hold.ts';
import { sameHold } from './lift-guard.ts';
import { dragHasPress, keepTyped } from './typing.ts';
import type { GestureKind } from './types.ts';

/** A point of a drag, in the element's own CSS pixels (units 'px') or in shares of it (units 'share'). */
export type DragAt = {
  x: number;
  y: number;
  /** Since the press, in the same units. */
  dx: number;
  dy: number;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  /** ⌃ on a Mac, Ctrl elsewhere, while held after the drag has started. */
  ctrlKey: boolean;
  pointerType: 'mouse' | 'pen' | 'touch';
  /** "drag:7" */
  gesture: string;
};

export type PointerDragOptions = {
  units?: 'px' | 'share';
  /** Travel before a drag starts, in the element's own pixels. Default 3 for a mouse or pen, 8 for a finger. */
  slop?: number;
  /**
   * The press is the drag's start, with no slop and no travel asked for: what is under the pointer is given at once (a
   * colour's field, a strip), and a press let go where it was is a whole drag, its end told with `moved` true. Default
   * false.
   */
  fromPress?: boolean;
  axis?: 'x' | 'y' | 'both';
  /** A touch that starts this near a side of the screen starts nothing (the system's swipe). Default 16. */
  edge?: number;
  disabled?: boolean;
  /** The press, before the slop. */
  onPress?(at: DragAt): void;
  /**
   * Whether the travel is this drag's: asked as the slop is passed, before anything else. false leaves it to the browser
   * (a finger's scroll goes on), and what is typed elsewhere on the page as it is. Anything else begins the drag: a text
   * still being typed is then kept first, and drawn, so that `onStart` reads what was kept.
   */
  accept?(at: DragAt): boolean;
  /** The slop passed. Return false to refuse: nothing is captured and the browser keeps the gesture. */
  onStart?(at: DragAt): boolean | void;
  /** At most once a frame, with the latest point. */
  onMove(at: DragAt): void;
  /** At the release; `moved` is false when the slop was never passed (a click). */
  onEnd?(at: DragAt, moved: boolean): void;
  /** Esc, pointercancel, a lost capture, a second finger, or cancel(). Nothing else is called for that gesture after it. */
  onCancel?(gesture: string): void;
  /** A second finger landing mid-drag: 'cancel' (the default: two fingers are the view), or a function that hears it while the first finger drags on. */
  secondPointer?: 'cancel' | ((at: DragAt) => void);
  /**
   * Under touch, start only after a long press has lifted the thing (useLongPress with onLift), and then with no
   * slop of its own: the drag starts the moment the hold's travel makes it a carry. Travel before the lift hands the
   * gesture back to the browser (a scroll). A mouse or a pen drags as usual. Give the element touch-action: pan-y
   * (pan-x in a sideways list), so that a swipe before the hold scrolls the list. Default false.
   */
  afterHold?: boolean;
  /**
   * The `touch-action` the part gives the element on purpose, when it is not one this hook expects (none, or the pan
   * across a one-axis drag): a drag that yields to the browser's own scroll by design. In development the element's
   * value is then checked against this too, and a value that is neither (a stylesheet that changed it) is said, with
   * both named. Written as CSS writes it ("pan-x pan-y"; the order of its words does not matter).
   */
  touchAction?: string;
};

/** What a part of the package's own may hear besides. */
export type DragEngineOptions = PointerDragOptions & {
  /**
   * A press that came to neither a drag nor a click, with no other in hand: not taken at all (⌃ on a Mac, the edge of the
   * screen), given up before the slop by what would have cancelled a drag, refused by `accept` or `onStart`, or left to
   * the browser. What was begun with the press is taken back here.
   */
  onLapse?(): void;
};

/** Whether two values of touch-action say the same, whatever the order of their words. */
export function sameTouchAction(a: string, b: string): boolean {
  const words = (v: string): string => v.trim().split(/\s+/).sort().join(' ');
  return words(a) === words(b);
}

/** The drag's engine, free of React: the hook below wires it to an element, and useValue to its own handlers. */
export type PointerDrag = {
  press(event: PointerEvent, element: HTMLElement): void;
  move(event: PointerEvent): void;
  release(event: PointerEvent): void;
  /** pointercancel */
  abort(event: PointerEvent): void;
  /** lostpointercapture */
  lost(event: PointerEvent): void;
  cancel(): void;
  /** This element has gone from the page: a drag that had hold of it ends as a cancel. One on another element goes on. */
  gone(element: HTMLElement): void;
  /** Drops a live drag silently (no callback) and removes every listener: for unmounting. */
  dispose(): void;
};

type Live = {
  element: HTMLElement;
  /** What was pressed: the element, or something in it (a field that is being typed in). */
  on: Element;
  view: Window;
  pointerId: number;
  pointerType: DragAt['pointerType'];
  gesture: string;
  left: number;
  top: number;
  scaleX: number;
  scaleY: number;
  width: number;
  height: number;
  startX: number;
  startY: number;
  started: boolean;
  captured: boolean;
  pending: DragAt | null;
  sent: DragAt | null;
  frame: number;
  seen: Event | null;
  detach: () => void;
};

const isMac = (view: Window): boolean => /mac/i.test(view.navigator?.platform ?? '');

const typeOf = (event: PointerEvent): DragAt['pointerType'] =>
  event.pointerType === 'touch' || event.pointerType === 'pen' ? event.pointerType : 'mouse';

let warned = false;
function warnTouchAction(element: HTMLElement, view: Window, options: PointerDragOptions): void {
  if (warned) return;
  const action = view.getComputedStyle?.(element).touchAction ?? '';
  if (action === '') return;
  const axis = options.axis;
  if (options.afterHold) {
    // A thing carried by a hold sits in a list that scrolls: the swipe before the hold is the list's, and the long
    // press keeps the carry from scrolling once the thing is lifted.
    if (action.includes('pan-y') || action.includes('pan-x')) return;
    warned = true;
    console.warn(`POP UI: a drag with afterHold has touch-action "${action}". Give it touch-action: pan-y (pan-x in a sideways list): a swipe before the hold then scrolls the list, and the carry after it does not.`);
    return;
  }
  const fine = action === 'none' || (axis === 'x' && action.includes('pan-y')) || (axis === 'y' && action.includes('pan-x'));
  const declared = options.touchAction;
  if (fine || (declared !== undefined && sameTouchAction(action, declared))) return;
  warned = true;
  if (declared !== undefined)
    console.warn(`POP UI: a drag's element has touch-action "${action}" where its part declared "${declared}": a stylesheet has changed it, so a browser on a touch screen may take the drag or keep the scroll the part leaves to it.`);
  else console.warn(`POP UI: a drag's element has touch-action "${action}", so a browser on a touch screen may take the drag. Give it touch-action: none, or pan-y for a sideways drag.`);
}

/**
 * Makes a drag engine. `read` gives the latest options on every event, so a component can pass new callbacks on
 * every render without making a new engine. `kind` names its gestures ("drag:7", "scrub:8"). `first` is done before a
 * drag begins, with what was pressed: what is typed anywhere else is kept (typing.ts); a value with a field of its own
 * settles that itself.
 */
export function createPointerDrag(read: () => DragEngineOptions, kind: GestureKind = 'drag', first: (pressed: Element) => void = keepTyped): PointerDrag {
  let live: Live | null = null;
  // A second finger that cancelled a drag: its own press must not start one. Forgotten when that finger lifts,
  // wherever it lifts.
  let ignored: { pointerId: number; forget: () => void } | null = null;

  const ignore = (view: Window, pointerId: number): void => {
    ignored?.forget();
    const lifted = (event: PointerEvent): void => {
      if (event.pointerId === pointerId) forget();
    };
    const forget = (): void => {
      view.removeEventListener('pointerup', lifted, true);
      view.removeEventListener('pointercancel', lifted, true);
      if (ignored?.pointerId === pointerId) ignored = null;
    };
    view.addEventListener('pointerup', lifted, true);
    view.addEventListener('pointercancel', lifted, true);
    ignored = { pointerId, forget };
  };

  const pointAt = (s: Live, event: PointerEvent | { clientX: number; clientY: number }, keys: Partial<DragAt>): DragAt => {
    const share = read().units === 'share';
    let x = (event.clientX - s.left) / s.scaleX;
    let y = (event.clientY - s.top) / s.scaleY;
    const axis = read().axis ?? 'both';
    if (s.started && axis === 'x') y = s.startY;
    if (s.started && axis === 'y') x = s.startX;
    let dx = x - s.startX;
    let dy = y - s.startY;
    if (share) {
      const w = s.width || 1;
      const h = s.height || 1;
      x /= w;
      dx /= w;
      y /= h;
      dy /= h;
    }
    return {
      x,
      y,
      dx,
      dy,
      shiftKey: keys.shiftKey ?? false,
      altKey: keys.altKey ?? false,
      metaKey: keys.metaKey ?? false,
      ctrlKey: keys.ctrlKey ?? false,
      pointerType: s.pointerType,
      gesture: s.gesture,
    };
  };

  const pointOf = (s: Live, event: PointerEvent): DragAt =>
    pointAt(s, event, { shiftKey: event.shiftKey, altKey: event.altKey, metaKey: event.metaKey, ctrlKey: event.ctrlKey });

  // Ends the drag's life: no callback here, the callers say what happened.
  const finish = (s: Live): void => {
    if (s.frame) s.view.cancelAnimationFrame(s.frame);
    s.frame = 0;
    s.detach();
    if (s.started) markDragging(s.pointerId, false);
    s.element.removeAttribute('data-dragging');
    if (s.captured && s.element.hasPointerCapture?.(s.pointerId)) {
      try {
        s.element.releasePointerCapture(s.pointerId);
      } catch {
        // The pointer is already gone: nothing to release.
      }
    }
    if (live === s) live = null;
  };

  const lapse = (s: Live): void => {
    finish(s);
    read().onLapse?.();
  };

  const sendCancel = (s: Live): void => {
    if (!s.started) return lapse(s);
    finish(s);
    read().onCancel?.(s.gesture);
  };

  /** A press whose hold was answered, by the part or by what is round it (a menu, a name), is that and no more: going on, it
   *  starts no drag, and its lift is no click. For a part that hears of a lapse; any other goes on as it did. */
  const answered = (s: Live): boolean => {
    if (!read().onLapse || !wasAnswered(s.pointerId)) return false;
    lapse(s);
    return true;
  };

  const flush = (s: Live): void => {
    s.frame = 0;
    const at = s.pending;
    s.pending = null;
    if (at && live === s) {
      s.sent = at;
      read().onMove(at);
    }
  };

  const schedule = (s: Live, at: DragAt): void => {
    s.pending = at;
    if (!s.frame) s.frame = s.view.requestAnimationFrame(() => flush(s));
  };

  /** The drag begins: false when it was refused. */
  const start = (s: Live, at: DragAt): boolean => {
    if (read().accept?.(at) === false) {
      lapse(s);
      return false;
    }
    first(s.on);
    // What was kept may have taken the element away.
    if (live !== s) return false;
    if (read().onStart?.(at) === false) {
      lapse(s);
      return false;
    }
    s.started = true;
    markDragging(s.pointerId, true);
    try {
      s.element.setPointerCapture(s.pointerId);
      s.captured = true;
    } catch {
      // A pointer the browser no longer knows: the drag goes on without capture.
    }
    s.element.setAttribute('data-dragging', '');
    return true;
  };

  const move = (event: PointerEvent): void => {
    const s = live;
    if (!s || event.pointerId !== s.pointerId || event === s.seen) return;
    // A mouse that moves with no button held was released where we could not hear it (outside the window, or
    // under a dialog): this move is the release. Where the button came up is not known, and this move may be far
    // from it, so the drag ends at the last point it was given, not here.
    if (s.pointerType === 'mouse' && event.buttons === 0) {
      release(event, true);
      return;
    }
    s.seen = event;
    const options = read();
    const at = pointOf(s, event);
    if (!s.started) {
      if (answered(s)) return;
      const ownX = (event.clientX - s.left) / s.scaleX - s.startX;
      const ownY = (event.clientY - s.top) / s.scaleY - s.startY;
      const slop = options.slop ?? (s.pointerType === 'touch' ? 8 : 3);
      const hold = options.afterHold && s.pointerType === 'touch' ? holdAt(s.pointerId, event.clientX, event.clientY) : null;
      if (hold === 'none') {
        // Not lifted yet: travel past the slop is a scroll or a swipe, the browser's; under it, wait for the lift.
        if (Math.hypot(ownX, ownY) > slop) lapse(s);
        return;
      }
      if (hold === 'lifted') return;
      if (hold === null) {
        if (Math.hypot(ownX, ownY) < slop) return;
        const axis = options.axis ?? 'both';
        if ((axis === 'x' && Math.abs(ownY) > Math.abs(ownX)) || (axis === 'y' && Math.abs(ownX) > Math.abs(ownY))) {
          lapse(s);
          return;
        }
      }
      if (!start(s, at)) return;
    }
    schedule(s, pointOf(s, event));
  };

  // `late`: the release was found by a later move with no button held, so the event's own point is not where the
  // button came up; the last point the drag was given (a move still waiting for its frame, else the last one handed
  // over) is.
  const release = (event: PointerEvent, late = false): void => {
    const s = live;
    if (!s || event.pointerId !== s.pointerId) return;
    if (!s.started) {
      if (answered(s)) return;
      const at = late ? pointAt(s, { clientX: s.left + s.startX * s.scaleX, clientY: s.top + s.startY * s.scaleY }, {}) : pointOf(s, event);
      finish(s);
      read().onEnd?.(at, false);
      return;
    }
    if (s.frame) s.view.cancelAnimationFrame(s.frame);
    s.frame = 0;
    const last = s.pending ?? s.sent;
    const at = late && last ? last : pointOf(s, event);
    const changed = !s.sent || s.pending !== null || at.x !== s.sent.x || at.y !== s.sent.y;
    s.pending = null;
    finish(s);
    if (changed) read().onMove(at);
    read().onEnd?.(at, true);
  };

  const abort = (event: PointerEvent): void => {
    if (live && event.pointerId === live.pointerId) sendCancel(live);
  };

  // Only the element's own loss of the capture ends the drag. Under a finger the browser first captures the pointer
  // to the child it landed on (the name's word, a track's number); when the drag captures it to the element, that
  // child loses it, and its lostpointercapture bubbles here with the same pointer: that is the hand-over, not a loss.
  const lost = (event: PointerEvent): void => {
    if (live && live.captured && event.pointerId === live.pointerId && event.target === live.element) sendCancel(live);
  };

  const press = (event: PointerEvent, element: HTMLElement): void => {
    if (live) return;
    const options = read();
    const view = element.ownerDocument.defaultView;
    const pointerType = typeOf(event);
    const edge = options.edge ?? 16;
    if (
      !view ||
      options.disabled ||
      event.button !== 0 ||
      event.pointerId === ignored?.pointerId ||
      // ⌃ at the press is a right click on a Mac: the menu's, not a drag's.
      (event.ctrlKey && isMac(view)) ||
      (pointerType === 'touch' && (event.clientX < edge || event.clientX > view.innerWidth - edge))
    ) {
      options.onLapse?.();
      return;
    }
    const box = element.getBoundingClientRect();
    const scaleX = element.offsetWidth > 0 && box.width > 0 ? box.width / element.offsetWidth : 1;
    const scaleY = element.offsetHeight > 0 && box.height > 0 ? box.height / element.offsetHeight : 1;
    const startX = (event.clientX - box.left) / scaleX;
    const startY = (event.clientY - box.top) / scaleY;

    const onKey = (key: KeyboardEvent): void => {
      if (key.key !== 'Escape' || !live?.started) return;
      key.preventDefault();
      key.stopImmediatePropagation();
      sendCancel(live);
    };
    const onDown = (down: PointerEvent): void => {
      const s = live;
      if (!s || down.pointerId === s.pointerId || s.pointerType !== 'touch' || down.pointerType !== 'touch') return;
      ignore(s.view, down.pointerId);
      const second = read().secondPointer;
      if (typeof second === 'function' && s.started) second(pointOf(s, down));
      else sendCancel(s);
    };
    const onMove = (e: PointerEvent): void => move(e);
    const onUp = (e: PointerEvent): void => release(e);
    const onAbort = (e: PointerEvent): void => abort(e);
    // The window lost focus (another app, a system dialog): the release may never come, so the drag is given up.
    // Only the window's own blur: a field inside it losing focus is not the window's.
    const onBlur = (event: Event): void => {
      if (event.target !== view && event.target !== view.document) return;
      if (live) sendCancel(live);
    };
    // A phone says for itself that a finger is held still, in a drag too: one begun with the press, or that rests after a
    // few pixels. The press is the drag's, and opens no menu; a mouse's other button does, whatever its first one drags.
    const onHeld = (event: Event): void => {
      if (live?.started && live.pointerType !== 'mouse') sameHold(event);
    };
    view.addEventListener('blur', onBlur);
    view.addEventListener('contextmenu', onHeld, true);
    view.addEventListener('keydown', onKey, true);
    view.addEventListener('pointerdown', onDown, true);
    view.addEventListener('pointermove', onMove, true);
    view.addEventListener('pointerup', onUp, true);
    view.addEventListener('pointercancel', onAbort, true);

    const s: Live = {
      element,
      on: event.target as Element,
      view,
      pointerId: event.pointerId,
      pointerType,
      gesture: nextGesture(kind),
      left: box.left,
      top: box.top,
      scaleX,
      scaleY,
      width: element.offsetWidth || box.width,
      height: element.offsetHeight || box.height,
      startX,
      startY,
      started: false,
      captured: false,
      pending: null,
      sent: null,
      frame: 0,
      seen: null,
      detach: () => {
        view.removeEventListener('blur', onBlur);
        view.removeEventListener('contextmenu', onHeld, true);
        view.removeEventListener('keydown', onKey, true);
        view.removeEventListener('pointerdown', onDown, true);
        view.removeEventListener('pointermove', onMove, true);
        view.removeEventListener('pointerup', onUp, true);
        view.removeEventListener('pointercancel', onAbort, true);
      },
    };
    live = s;
    forgetAnswer(s.pointerId);
    dragHasPress(view);
    // The mode asked at the call, as a bundler replaces it and inside a try for a page with no `process` (see
    // developing() in react/parts.ts): a production bundle leaves the warning and its sentence out.
    try {
      if (process.env.NODE_ENV !== 'production') warnTouchAction(element, view, options);
    } catch {}
    options.onPress?.(pointOf(s, event));
    if (options.fromPress && live === s && start(s, pointOf(s, event))) schedule(s, pointOf(s, event));
  };

  return {
    press,
    move,
    release,
    abort,
    lost,
    cancel: () => {
      if (live) sendCancel(live);
    },
    gone: (element) => {
      if (live?.element === element) sendCancel(live);
    },
    dispose: () => {
      if (live) finish(live);
      ignored?.forget();
    },
  };
}

/** Keeps the latest value in a ref, written after each render, for handlers that outlive it. */
export function useLatest<T>(value: T): { readonly current: T } {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

/**
 * A drag on an element of your own. Put `ref` on the element; the hook listens to it natively, so React does not
 * render per move.
 */
export function usePointerDrag<E extends HTMLElement = HTMLElement>(
  options: PointerDragOptions,
): { ref: (element: E | null) => void; cancel(): void } {
  const latest = useLatest(options);
  const [{ drag, hears }] = useState(() => {
    const drag = createPointerDrag(() => latest.current);
    // The same functions for as long as the drag is there: an element that takes the ref again without having let go of it
    // (a ref joined with another by hand, at every draw) hears each event once all the same.
    const hears = Object.entries({
      pointerdown: (event: PointerEvent) => drag.press(event, event.currentTarget as HTMLElement),
      pointermove: drag.move,
      pointerup: (event: PointerEvent) => drag.release(event),
      pointercancel: drag.abort,
      lostpointercapture: drag.lost,
    }) as [string, EventListener][];
    return { drag, hears };
  });
  // Whether what asked for the drag is on the page: taken away with its element, it is told nothing.
  const there = useRef(false);
  useLayoutEffect(() => {
    there.current = true;
    return () => void (there.current = false);
  }, []);
  useEffect(() => () => drag.dispose(), [drag]);
  const ref = useCallback(
    (element: E | null) => {
      if (!element) return;
      for (const [type, hear] of hears) element.addEventListener(type, hear);
      return () => {
        for (const [type, hear] of hears) element.removeEventListener(type, hear);
        // Still on the page, it was taken again in the same draw (a ref that is new each time), or is hidden for a moment
        // behind a Suspense fallback: the hand has hold of it, the window hears that hand, and the drag goes on.
        queueMicrotask(() => {
          if (element.isConnected) return;
          if (there.current) drag.gone(element);
          else drag.dispose();
        });
      };
    },
    [drag, hears],
  );
  return { ref, cancel: drag.cancel };
}
