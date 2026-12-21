'use client';
// Two fingers are always the view: a pinch zooms about the fingers and their travel pans, both at once, while one
// finger stays the consumer's (the thing under it). A double tap and a long press are told too. The phone's form of
// useTrackpad. A mouse or a pen is ignored.
import { useEffect, type RefObject } from 'react';
import { swallowNextClick } from './hold.ts';
import { sameTouchAction, useLatest } from './use-pointer-drag.ts';

export type TouchViewHandlers = {
  /** A pinch: multiply the zoom by factor about at (the area's own pixels). Called after pan for the same move. */
  zoom(factor: number, at: { x: number; y: number }): void;
  /** The fingers' middle moved, in the area's own pixels. */
  pan(dx: number, dy: number): void;
  longPress?(at: { x: number; y: number }): void;
  /** Two fingers are down: cancel what one finger began. */
  start?(): void;
  /** Fewer than two fingers remain: commit the view. */
  end?(): void;
  doubleTap?(at: { x: number; y: number }): void;
};

export type TouchViewOptions = {
  /** A touch that starts this near a side of the screen is the system's and is ignored. Default 16. */
  edge?: number;
  disabled?: boolean;
  /**
   * The `touch-action` the part gives the area on purpose, when it is not none: an area the browser still scrolls
   * with one finger, whose two fingers the part keeps from the page itself. In development the area's value is then
   * checked against this too, and a value that is neither (a stylesheet that changed it) is said, with both named.
   * Written as CSS writes it ("pan-x pan-y"; the order of its words does not matter).
   */
  touchAction?: string;
};

type Point = { x: number; y: number };
type Finger = Point & {
  pressedAt: number;
  startX: number;
  startY: number;
  /** Pressed soon after a tap and near it: its own tap makes a double tap. */
  second: boolean;
};

// The rules of a tap and a hold, in the area's own pixels and in milliseconds.
const SLOP = 8;
const TAP_LONGEST = 500;
/** From the first tap's release to the second tap's press. */
const TAPS_APART = 300;
/** How far apart the two taps of a double tap may land. */
const TAPS_NEAR = 24;
const HOLD = 450;

let warned = false;
function warnTouchAction(element: HTMLElement, view: Window, declared: string | undefined): void {
  if (warned) return;
  const action = view.getComputedStyle?.(element).touchAction ?? '';
  if (action === '' || action === 'none' || (declared !== undefined && sameTouchAction(action, declared))) return;
  warned = true;
  if (declared !== undefined)
    console.warn(`POP UI: a touch view's area has touch-action "${action}" where its part declared "${declared}": a stylesheet has changed it, so the browser may zoom or scroll the page under a pinch.`);
  else console.warn(`POP UI: a touch view's area has touch-action "${action}", so the browser may zoom or scroll the page under a pinch. Give it touch-action: none.`);
}

export function useTouchView(area: RefObject<HTMLElement | null>, on: TouchViewHandlers, options: TouchViewOptions = {}): void {
  const latest = useLatest({ on, edge: options.edge ?? 16, touchAction: options.touchAction });
  const disabled = options.disabled ?? false;

  useEffect(() => {
    const element = area.current;
    const view = element?.ownerDocument.defaultView;
    if (!element || !view || disabled) return;

    // The area's place and drawn scale, measured when a finger lands: a pinch keeps the place it began with.
    let box = { left: 0, top: 0, scaleX: 1, scaleY: 1 };
    const measure = (): void => {
      const rect = element.getBoundingClientRect();
      const scaleX = element.offsetWidth > 0 && rect.width > 0 ? rect.width / element.offsetWidth : 1;
      const scaleY = element.offsetHeight > 0 && rect.height > 0 ? rect.height / element.offsetHeight : scaleX;
      box = { left: rect.left, top: rect.top, scaleX, scaleY };
    };
    const local = (event: PointerEvent): Point => ({ x: (event.clientX - box.left) / box.scaleX, y: (event.clientY - box.top) / box.scaleY });

    const fingers = new Map<number, Finger>();
    /** The two fingers of a live pinch, their last distance and middle. */
    let pinch: { a: number; b: number; distance: number; middle: Point } | null = null;
    /** The one finger that may become a tap or a hold. */
    let single: number | null = null;
    let holdTimer: ReturnType<typeof setTimeout> | undefined;
    let lastTap: { at: number; x: number; y: number } | null = null;
    let swallowing: { off(): void } | null = null;

    const stopHold = (): void => {
      clearTimeout(holdTimer);
      holdTimer = undefined;
    };

    const middleOf = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

    // The window hears the fingers only while one is down, wherever they go and whatever captures them.
    const listen = (live: boolean): void => {
      if (live) {
        view.addEventListener('pointermove', move, true);
        view.addEventListener('pointerup', up, true);
        view.addEventListener('pointercancel', cancel, true);
      } else {
        view.removeEventListener('pointermove', move, true);
        view.removeEventListener('pointerup', up, true);
        view.removeEventListener('pointercancel', cancel, true);
      }
    };

    const down = (event: PointerEvent): void => {
      if (event.pointerType !== 'touch') return;
      const { edge } = latest.current;
      if (event.clientX < edge || event.clientX > view.innerWidth - edge) return;
      if (fingers.size === 0) {
        measure();
        listen(true);
        // The mode asked at the call, as a bundler replaces it and inside a try for a page with no `process` (see
        // developing() in react/parts.ts): a production bundle leaves the warning and its sentence out.
        try {
          if (process.env.NODE_ENV !== 'production') warnTouchAction(element, view, latest.current.touchAction);
        } catch {}
      }
      const point = local(event);
      const second = lastTap !== null && event.timeStamp - lastTap.at < TAPS_APART && Math.hypot(point.x - lastTap.x, point.y - lastTap.y) <= TAPS_NEAR;
      fingers.set(event.pointerId, { ...point, pressedAt: event.timeStamp, startX: point.x, startY: point.y, second });

      if (fingers.size === 1 && !pinch) {
        single = event.pointerId;
        const pointerId = event.pointerId;
        if (latest.current.on.longPress) {
          holdTimer = setTimeout(() => {
            holdTimer = undefined;
            const finger = fingers.get(pointerId);
            if (!finger || single !== pointerId) return;
            single = null;
            view.navigator?.vibrate?.(10);
            swallowing?.off();
            swallowing = swallowNextClick(view, pointerId);
            latest.current.on.longPress?.({ x: finger.startX, y: finger.startY });
          }, HOLD);
        }
        return;
      }

      if (fingers.size === 2 && !pinch) {
        // The second finger: one finger's tap, hold or drag is over, and the view is the two fingers'.
        stopHold();
        single = null;
        lastTap = null;
        const [[a, pa], [b, pb]] = [...fingers.entries()] as [[number, Finger], [number, Finger]];
        pinch = { a, b, distance: Math.hypot(pa.x - pb.x, pa.y - pb.y) || 1, middle: middleOf(pa, pb) };
        latest.current.on.start?.();
      }
    };

    const move = (event: PointerEvent): void => {
      const finger = fingers.get(event.pointerId);
      if (!finger) return;
      const point = local(event);
      finger.x = point.x;
      finger.y = point.y;
      if (single === event.pointerId && Math.hypot(point.x - finger.startX, point.y - finger.startY) > SLOP) {
        // A drag or a scroll of the thing: neither a tap nor a hold.
        stopHold();
        single = null;
      }
      const p = pinch;
      if (!p || (event.pointerId !== p.a && event.pointerId !== p.b)) return;
      const a = fingers.get(p.a);
      const b = fingers.get(p.b);
      if (!a || !b) return;
      // A turn of the fingers changes neither their distance nor their middle: it is ignored.
      const distance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const middle = middleOf(a, b);
      const factor = distance / p.distance;
      const dx = middle.x - p.middle.x;
      const dy = middle.y - p.middle.y;
      p.distance = distance;
      p.middle = middle;
      // Pan first, then zoom about where the middle is now: applied in this order, the point under the fingers stays.
      const { on } = latest.current;
      if (dx !== 0 || dy !== 0) on.pan(dx, dy);
      if (factor !== 1) on.zoom(factor, middle);
    };

    const lift = (event: PointerEvent, tapped: boolean): void => {
      const finger = fingers.get(event.pointerId);
      if (!finger) return;
      fingers.delete(event.pointerId);
      const wasSingle = single === event.pointerId;
      if (wasSingle) {
        stopHold();
        single = null;
      }
      if (pinch && (event.pointerId === pinch.a || event.pointerId === pinch.b)) {
        // A finger that remains tells nothing (no tap, no hold) until it is lifted and pressed again.
        pinch = null;
        latest.current.on.end?.();
      }
      if (fingers.size === 0) listen(false);
      // Anything but a tap (a cancel, a drag, a finger of a pinch) ends a run of taps.
      if (!tapped || !wasSingle) {
        lastTap = null;
        return;
      }
      const point = local(event);
      const quick = event.timeStamp - finger.pressedAt < TAP_LONGEST && Math.hypot(point.x - finger.startX, point.y - finger.startY) <= SLOP;
      if (!quick) {
        lastTap = null;
        return;
      }
      if (finger.second && latest.current.on.doubleTap) {
        lastTap = null;
        latest.current.on.doubleTap({ x: finger.startX, y: finger.startY });
        return;
      }
      lastTap = { at: event.timeStamp, x: finger.startX, y: finger.startY };
    };

    const up = (event: PointerEvent): void => lift(event, true);
    const cancel = (event: PointerEvent): void => lift(event, false);

    // Safari's own pinch events would zoom the page: the area's fingers are the view's.
    const gesture = (event: Event): void => event.preventDefault();

    element.addEventListener('pointerdown', down, true);
    element.addEventListener('gesturestart', gesture);
    element.addEventListener('gesturechange', gesture);
    return () => {
      stopHold();
      swallowing?.off();
      listen(false);
      element.removeEventListener('pointerdown', down, true);
      element.removeEventListener('gesturestart', gesture);
      element.removeEventListener('gesturechange', gesture);
    };
  }, [area, latest, disabled]);
}
