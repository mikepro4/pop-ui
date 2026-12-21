'use client';
// The trackpad on anything that has a scale: a pinch zooms about the fingers, two fingers sideways pan, and a
// sideways swipe with nowhere left to go is swallowed so it is never the browser's Back. Chrome and Firefox send a
// pinch as a wheel with Control held, Safari on a Mac as its own gesture events: both are taken, and both are kept
// from zooming the page. ⌘ with a mouse wheel zooms too. Up and down are left alone.
import { useEffect, type RefObject } from 'react';
import { useLatest } from './use-pointer-drag.ts';

/** Where the fingers are, in the scroller's own pixels from its top left, and whether they are over it. */
export type TrackpadPoint = { x: number; y: number; inside: boolean };

export type TrackpadOptions = {
  /** Called endAfter ms after the last zoom event: commit the view here. */
  onEnd?(): void;
  /** Default 180. */
  endAfter?: number;
  /** Swallow a sideways swipe that has nowhere to go, and set overscroll-behavior-x: none on the area and the scroller. Default true. Read when the hook mounts its elements. */
  swallowBack?: boolean;
};

/** Safari's gesture event: a scale since the gesture began, and where it is. */
type GestureLike = Event & { scale?: number; clientX?: number; clientY?: number };

/** A pinch step: the wheel's travel held to ±30 per event, so a mouse's notch (100 or more) is about a third of one. */
const zoomFactor = (deltaY: number): number => Math.exp(-Math.min(30, Math.max(-30, deltaY)) * 0.01);

/** How many pixels one unit of a wheel's delta is: a line is 16, a page the scroller's width (the window's without one). */
function pixelsPer(deltaMode: number, scroller: HTMLElement | null, view: Window): number {
  switch (deltaMode) {
    case 1:
      return 16;
    case 2:
      return scroller?.clientWidth ?? view.innerWidth;
    default:
      return 1;
  }
}

/** The wheel's sideways travel in pixels, or null when it moves up or down at least as much: that is the page's. */
function acrossOf(event: WheelEvent, unit: number): number | null {
  const across = event.deltaX * unit;
  const along = event.deltaY * unit;
  return Math.abs(across) <= Math.abs(along) ? null : across;
}

/**
 * Whether a scroller's sideways scroll starts at its right, so that scrollLeft runs from 0 down to minus the room: in
 * a vertical writing mode whose lines follow each other leftward, whatever the direction; in a horizontal one, when
 * it reads right to left.
 */
function startsRight(style: CSSStyleDeclaration): boolean {
  const mode = style.writingMode;
  if (mode === 'vertical-rl' || mode === 'sideways-rl') return true;
  if (mode === 'vertical-lr' || mode === 'sideways-lr') return false;
  return style.direction === 'rtl';
}

/**
 * How far the scroller can still go to that side, in pixels, read from its scrollLeft as it stands. Nothing when its
 * content fits. Started at the left, scrollLeft runs from 0 up to the room; started at the right (startsRight), from 0
 * down to minus the room. The start is exactly 0 either way; the end is counted a pixel short, so a position a
 * fraction before it is at the end.
 */
function roomAhead(scroller: HTMLElement, side: 'left' | 'right', fromRight: boolean): number {
  const range = scroller.scrollWidth - scroller.clientWidth;
  if (range <= 0) return 0;
  const at = scroller.scrollLeft;
  if (fromRight) return side === 'left' ? range - 1 + at : -at;
  return side === 'left' ? at : range - 1 - at;
}

/**
 * `area` is the whole surface that answers (a timeline's head and names included); `scroller` is the part that
 * pans. onZoom is called outside React: write styles there, and commit the view in options.onEnd. `deps` lists
 * what mounts the two elements anew.
 */
export function useTrackpad(
  area: RefObject<HTMLElement | null>,
  scroller: RefObject<HTMLElement | null>,
  onZoom: (factor: number, at: TrackpadPoint) => void,
  deps: readonly unknown[] = [],
  options: TrackpadOptions = {},
): void {
  const latest = useLatest({ onZoom, ...options });

  useEffect(() => {
    const element = area.current;
    const view = element?.ownerDocument.defaultView;
    if (!element || !view) return;

    // Chrome lets only the first wheel event of a swipe be cancelled, so preventing the swipe that has nowhere to go
    // cannot alone keep it from being Back: the area and the scroller also stop the overscroll from reaching the page.
    // Their own inline values are put back when the hook lets go.
    const held = [element, scroller.current].filter((el, i, all): el is HTMLElement => el !== null && all.indexOf(el) === i);
    const before = held.map((el) => [el.style.getPropertyValue('overscroll-behavior-x'), el.style.getPropertyPriority('overscroll-behavior-x')] as const);
    if (latest.current.swallowBack !== false) for (const el of held) el.style.setProperty('overscroll-behavior-x', 'none');

    let endTimer: ReturnType<typeof setTimeout> | undefined;
    const zoomed = (factor: number, at: TrackpadPoint): void => {
      latest.current.onZoom(factor, at);
      clearTimeout(endTimer);
      endTimer = setTimeout(() => latest.current.onEnd?.(), latest.current.endAfter ?? 180);
    };

    // In the scroller's own pixels: it may be drawn smaller or larger than it is (a figure in a docs page).
    const pointOf = (x: number, y: number): TrackpadPoint | null => {
      const sc = scroller.current;
      if (!sc) return null;
      const box = sc.getBoundingClientRect();
      const scaleX = sc.offsetWidth > 0 && box.width > 0 ? box.width / sc.offsetWidth : 1;
      const scaleY = sc.offsetHeight > 0 && box.height > 0 ? box.height / sc.offsetHeight : scaleX;
      return {
        x: (x - box.left) / scaleX,
        y: (y - box.top) / scaleY,
        inside: x >= box.left && x <= box.right && y >= box.top && y <= box.bottom,
      };
    };

    // A wheel with Control (a trackpad's pinch) or ⌘ zooms, and the page never does.
    const pinch = (event: WheelEvent, unit: number): void => {
      event.preventDefault();
      const at = pointOf(event.clientX, event.clientY);
      if (at) zoomed(zoomFactor(event.deltaY * unit), at);
    };

    const pan = (event: WheelEvent, sc: HTMLElement, unit: number): void => {
      const across = acrossOf(event, unit);
      if (across === null) return;
      if (roomAhead(sc, across < 0 ? 'left' : 'right', startsRight(view.getComputedStyle(sc))) <= 0) {
        if (latest.current.swallowBack !== false) event.preventDefault();
        return;
      }
      // Over the scroller the browser scrolls it itself, smoothly; over the rest of the area it is passed on.
      const overScroller = event.target instanceof view.Node && sc.contains(event.target);
      if (overScroller) return;
      event.preventDefault();
      sc.scrollLeft += across;
    };

    const wheel = (event: WheelEvent): void => {
      const sc = scroller.current;
      const unit = pixelsPer(event.deltaMode, sc, view);
      if (event.ctrlKey || event.metaKey) pinch(event, unit);
      else if (sc) pan(event, sc, unit);
    };

    // A pinch on an iPad's screen sends pointers as well as gesture events: while a finger is down the gesture
    // events are left to the touch view, so nothing zooms twice. The window hears the fingers lift only while one
    // is down.
    const touches = new Set<number>();
    const lifted = (event: PointerEvent): void => {
      touches.delete(event.pointerId);
      if (touches.size === 0) {
        view.removeEventListener('pointerup', lifted, true);
        view.removeEventListener('pointercancel', lifted, true);
      }
    };
    const down = (event: PointerEvent): void => {
      if (event.pointerType !== 'touch') return;
      if (touches.size === 0) {
        view.addEventListener('pointerup', lifted, true);
        view.addEventListener('pointercancel', lifted, true);
      }
      touches.add(event.pointerId);
    };

    let last = 1;
    const gestureStart = (event: Event): void => {
      event.preventDefault();
      last = 1;
    };
    const gestureChange = (event: GestureLike): void => {
      event.preventDefault();
      const scale = event.scale ?? 0;
      if (touches.size > 0 || !(scale > 0)) return;
      const at = pointOf(event.clientX ?? 0, event.clientY ?? 0);
      if (at) zoomed(scale / last, at);
      last = scale;
    };

    element.addEventListener('wheel', wheel, { passive: false });
    element.addEventListener('pointerdown', down, true);
    element.addEventListener('gesturestart', gestureStart);
    element.addEventListener('gesturechange', gestureChange);
    element.addEventListener('gestureend', gestureStart);
    return () => {
      held.forEach((el, i) => {
        const [value, priority] = before[i]!;
        if (value) el.style.setProperty('overscroll-behavior-x', value, priority);
        else el.style.removeProperty('overscroll-behavior-x');
      });
      clearTimeout(endTimer);
      element.removeEventListener('wheel', wheel);
      element.removeEventListener('pointerdown', down, true);
      element.removeEventListener('gesturestart', gestureStart);
      element.removeEventListener('gesturechange', gestureChange);
      element.removeEventListener('gestureend', gestureStart);
      view.removeEventListener('pointerup', lifted, true);
      view.removeEventListener('pointercancel', lifted, true);
    };
    // The elements are read when deps change, as the consumer says; the callbacks are always the latest.
  }, [area, scroller, latest, ...deps]);
}
