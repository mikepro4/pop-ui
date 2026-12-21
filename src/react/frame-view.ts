'use client';
// What a Frame tells the handles inside it: what it shows of its picture (the view), the picture's laid-out size, and
// the one conversion between places in shares of the picture and the frame's pixels. A handle is placed by it, so it
// stays on its spot of the picture at any zoom and at any scale the frame is drawn at.
import { createContext, useContext } from 'react';

/** What the frame shows of its picture: zoom 1 fits; x and y the middle shown, in shares of the picture. */
export type View = { zoom: number; x: number; y: number };
/** The modifier keys held during a gesture. */
export type Mods = { shift: boolean; alt: boolean; meta: boolean };

export const FIT: View = { zoom: 1, x: 0.5, y: 0.5 };
export const MOST_ZOOM = 8;

/** A view held where it shows only the picture: zoom 1 to 8, its middle never further out than the picture allows. */
export function holdView(view: View): View {
  const zoom = Math.min(MOST_ZOOM, Math.max(1, Number.isFinite(view.zoom) ? view.zoom : 1));
  const half = 0.5 / zoom;
  const hold = (n: number) => Math.min(1 - half, Math.max(half, Number.isFinite(n) ? n : 0.5));
  return { zoom, x: hold(view.x), y: hold(view.y) };
}

/** The view after zooming by `factor` about a point of the picture's box, in shares of the box (0 to 1). */
export function zoomAbout(view: View, factor: number, box: { x: number; y: number }): View {
  // The place of the picture under the point stays under it.
  const under = { x: view.x + (box.x - 0.5) / view.zoom, y: view.y + (box.y - 0.5) / view.zoom };
  const zoom = Math.min(MOST_ZOOM, Math.max(1, view.zoom * factor));
  return holdView({ zoom, x: under.x - (box.x - 0.5) / zoom, y: under.y - (box.y - 0.5) / zoom });
}

export type FrameGeometry = {
  view: View;
  /** The picture's box in its own (laid-out) pixels; 0 until it is measured. */
  width: number;
  height: number;
  /** A place in shares of the picture to the picture box's own pixels, through the view. */
  toPixels(at: { x: number; y: number }): { x: number; y: number };
  /** The box's own pixels to a place in shares of the picture. */
  toShares(px: { x: number; y: number }): { x: number; y: number };
  /** The control is disabled: its handles are not drawn. */
  disabled: boolean;
  /** Two fingers are on the picture: they are the view's, and no drag of one finger starts. */
  twoFingers(): boolean;
};

const never = (): boolean => false;

export function geometryOf(view: View, width: number, height: number, disabled = false, twoFingers: () => boolean = never): FrameGeometry {
  return {
    view,
    width,
    height,
    disabled,
    twoFingers,
    toPixels: (at) => ({ x: ((at.x - view.x) * view.zoom + 0.5) * width, y: ((at.y - view.y) * view.zoom + 0.5) * height }),
    toShares: (px) => ({ x: view.x + (px.x / (width || 1) - 0.5) / view.zoom, y: view.y + (px.y / (height || 1) - 0.5) / view.zoom }),
  };
}

export const FrameContext = createContext<FrameGeometry | null>(null);

/** Inside a Frame: its view and the conversion between the picture's shares and the frame's pixels. */
export function useFrame(): { view: View; toPixels(at: { x: number; y: number }): { x: number; y: number }; toShares(px: { x: number; y: number }): { x: number; y: number } } {
  return useContext(FrameContext) ?? geometryOf(FIT, 0, 0);
}
