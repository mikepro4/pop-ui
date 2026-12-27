'use client';
// What a picture's view gives the parts that stand on it: where the picture is drawn, who a press is for, and the layer
// they are drawn in. A part inside a CanvasView finds it here; a read-out that stands elsewhere (a bar over the picture)
// finds it through a CanvasViewProvider round both.
import { createContext, createElement as h, useContext, useMemo, useState, useSyncExternalStore, type JSX, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Point } from './canvas-math.ts';
import { createPresses, type Presses } from './canvas-press.ts';
import { createSurface, type CanvasDrawn, type Surface } from './canvas-surface.ts';
import type { View } from './frame-view.ts';

/** One view's store and its presses. The same for the life of the view: reading it draws nothing again. */
export type CanvasKit = { surface: Surface; presses: Presses };

export function createKit(view?: View): CanvasKit {
  const surface = createSurface(view);
  return { surface, presses: createPresses(surface) };
}

/** Of the view this is drawn in, or of the provider round it: null in neither. */
export const CanvasContext = createContext<CanvasKit | null>(null);
/** Of a provider round a view that is not drawn yet: the first view inside takes it. */
export const ProvidedContext = createContext<CanvasKit | null>(null);

/**
 * Round a CanvasView and what reads it from outside: a zoom read-out in the bar over the picture, a ruler beside it. One
 * view to a provider. Not needed for what is drawn inside the view.
 */
export function CanvasViewProvider(props: { children?: ReactNode }): JSX.Element {
  const [kit] = useState(() => createKit());
  return h(ProvidedContext.Provider, { value: kit }, h(CanvasContext.Provider, { value: kit }, props.children));
}

/** No view at all: the picture's units are the page's pixels, and every move does nothing. */
const NOWHERE = /* @__PURE__ */ createSurface();

export type CanvasViewNow = {
  /** The view when its last gesture ended: zoom 1 fits; x and y the middle shown, in shares of the frame. */
  view: View;
  /** Pixels per unit of the frame, then: the true zoom (1 is 100%). */
  scale: number;
  /** A point of the page (clientX, clientY) in the frame's units, as the picture is drawn at the moment of asking. */
  toFrame(client: Point): Point;
  /** A point of the frame in the page's pixels, at the moment of asking. */
  toScreen(at: Point): Point;
  fit(): void;
  /** Zooms to a true scale, about a point of the frame (default: the middle of what is shown). */
  zoomTo(scale: number, about?: Point): void;
  /**
   * For what is drawn over the picture by a script (a ruler, somebody's pointer): `place` is called now, and once in
   * every frame that draws the picture elsewhere, with where it stands. Returns the way to stop.
   */
  follow(place: (now: CanvasDrawn) => void): () => void;
};

/** Inside a CanvasView (or a CanvasViewProvider): the view, the conversions and the moves. */
export function useCanvasView(): CanvasViewNow {
  const surface = useContext(CanvasContext)?.surface ?? NOWHERE;
  const { view, scale } = useSyncExternalStore(surface.subscribe, surface.settled, surface.settled);
  const { toFrame, toScreen, fit, zoomTo, follow } = surface;
  return useMemo(() => ({ view, scale, toFrame, toScreen, fit, zoomTo, follow }), [view, scale, toFrame, toScreen, fit, zoomTo, follow]);
}

const nothing = (): null => null;
const never = (): (() => void) => () => {};

/** What a picture's own rulers cover of its area, from the top and from the left (px; --pu-rulers-size): nothing is seen there. */
export const ruledOff = (inside: Element): number => (inside.closest('.pu-canvas')?.querySelector(':scope > .pu-rulers > .pu-rulers__ruler') ? 20 : 0);

/** Drawn over the picture, in its area's own pixels, unscaled: null until there is a view to draw it over. */
export function OverPicture(props: { children?: ReactNode }): ReactNode {
  const surface = useContext(CanvasContext)?.surface;
  const over = useSyncExternalStore(surface?.subscribe ?? never, () => surface?.over ?? null, nothing);
  return over ? createPortal(props.children, over) : null;
}
