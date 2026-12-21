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
  /** Swallow a sideways swipe that has nowhere to go. Default true. */
  swallowBack?: boolean;
};

/** Safari's gesture event: a scale since the gesture began, and where it is. */
type GestureLike = Event & { scale?: number; clientX?: number; clientY?: number };

/** A pinch step: the wheel's travel held to ±30 per event, so a mouse's notch (100 or more) is about a third of one. */
const zoomFactor = (deltaY: number): number => Math.exp(-Math.min(30, Math.max(-30, deltaY)) * 0.01);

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

    const wheel = (event: WheelEvent): void => {
      const sc = scroller.current;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? (sc?.clientWidth ?? view.innerWidth) : 1;
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        const at = pointOf(event.clientX, event.clientY);
        if (at) zoomed(zoomFactor(event.deltaY * unit), at);
        return;
      }
      if (!sc) return;
      const dx = event.deltaX * unit;
      if (Math.abs(dx) <= Math.abs(event.deltaY * unit)) return;
      const room = sc.scrollWidth - sc.clientWidth;
      const stuck = room <= 0 || (dx < 0 && sc.scrollLeft <= 0) || (dx > 0 && sc.scrollLeft >= room - 1);
      if (stuck) {
        if (latest.current.swallowBack !== false) event.preventDefault();
        return;
      }
      // Over the scroller the browser scrolls it itself, smoothly; over the rest of the area it is passed on.
      if (!(event.target instanceof view.Node) || !sc.contains(event.target)) {
        event.preventDefault();
        sc.scrollLeft += dx;
      }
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
