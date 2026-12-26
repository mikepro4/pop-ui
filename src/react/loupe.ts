'use client';
// The loupe over a finger that places something on a picture: a round glass above it with what the finger covers, painted by
// the application, which alone knows its picture. Drawn outside React, at the end of the body, and only while a finger moves
// something: there is nothing of it on the page at rest, and it goes in the event that ends the gesture.
//
// It stands straight over the finger. Where the window leaves no room there it goes round the finger, always as far from it,
// to the side with more room; and it is never past the window's edge.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { toPage, type Point } from './canvas-math.ts';
import type { Taker } from './canvas-press.ts';
import type { Surface } from './canvas-surface.ts';
import { carryScope } from './float.ts';

/** What the loupe shows now. */
export type LoupePlace = {
  /** The place in its middle, in the picture's own units: a `CanvasView`'s frame units, or shares of a `Frame`'s picture. */
  at: Point;
  /** How many of the loupe's pixels one of those units takes, across and down. */
  scale: Point;
  /** How wide and high it is, in CSS pixels. */
  size: number;
};

/**
 * Paints the picture into the loupe, at most once a frame. The context is clear, and stands in the picture's own units with
 * the place in the middle: draw the picture as you would draw all of it, `context.drawImage(picture, 0, 0, 1920, 1080)`
 * under a `CanvasView`, `context.drawImage(picture, 0, 0, 1, 1)` under a `Frame`.
 */
export type LoupePaint = (context: CanvasRenderingContext2D, place: LoupePlace) => void;

export type Loupe = {
  /**
   * Shows it over a finger at `finger` (clientX, clientY), with the place `at` of the picture in its middle. `scale`: how many
   * pixels of the page one of the picture's units takes, or two numbers, across and down. Call it at every move.
   */
  show(finger: Point, at: Point, scale: number | Point): void;
  /** Takes it away, at once. */
  hide(): void;
};

/** How much larger than on the page the picture is in it. */
const ZOOM = 2;
/** Between the finger's place and the glass, and between the glass and the window's edge (px). */
const CLEAR = 28;
const EDGE = 8;
/** Its side where the stylesheet cannot be read. */
const SIZE = 112;

/** Where the glass stands, its upper left corner: over the finger, or round it where there is no room over it. `side`: the way
 *  it went last, which it keeps while it is off the finger's own line. */
export function loupeAt(finger: Point, size: number, room: { width: number; height: number; top?: number }, side: -1 | 0 | 1 = 0): Point & { side: -1 | 0 | 1 } {
  const away = size / 2 + CLEAR;
  const highest = (room.top ?? 0) + EDGE + size / 2;
  const y = Math.max(highest, finger.y - away);
  const over = finger.y - y;
  const aside = over >= away ? 0 : Math.sqrt(away * away - over * over);
  const way = aside < 0.5 ? 0 : side || (finger.x > room.width / 2 ? -1 : 1);
  const x = Math.min(room.width - EDGE - size / 2, Math.max(EDGE + size / 2, finger.x + way * aside));
  return { x: x - size / 2, y: y - size / 2, side: way };
}

/** One loupe. `from`: what it takes its theme from, in the window it stands in; `paint`: read at each drawing. */
export function createLoupe(from: () => Element | null, paint: () => LoupePaint | undefined): Loupe {
  let glass: { el: HTMLElement; context: CanvasRenderingContext2D; view: Window; size: number; top: number; density: number; side: -1 | 0 | 1; frame: number } | null = null;
  let place: { at: Point; scale: Point } | null = null;

  const open = (): typeof glass => {
    const root = from();
    const view = root?.ownerDocument.defaultView;
    if (!root || !view) return null;
    const doc = root.ownerDocument;
    const canvas = doc.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return null;
    const el = Object.assign(doc.createElement('div'), { className: 'pu-loupe' });
    el.setAttribute('aria-hidden', 'true');
    carryScope(root, el);
    el.append(canvas);
    doc.body.append(el);
    const size = el.offsetWidth || SIZE;
    const density = view.devicePixelRatio || 1;
    canvas.width = canvas.height = Math.round(size * density);
    // Read as the highest it may stand.
    const top = parseFloat(view.getComputedStyle(el).scrollMarginTop) || 0;
    return { el, context, view, size, top, density, side: 0, frame: 0 };
  };
  const draw = (): void => {
    const draws = paint();
    if (!glass || !place || !draws) return;
    const { context, size, density } = glass;
    const { at } = place;
    const scale = { x: place.scale.x * ZOOM, y: place.scale.y * ZOOM };
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    context.save();
    context.setTransform(scale.x * density, 0, 0, scale.y * density, (size / 2 - at.x * scale.x) * density, (size / 2 - at.y * scale.y) * density);
    draws(context, { at, scale, size });
    context.restore();
  };
  const hide = (): void => {
    if (glass) {
      glass.view.cancelAnimationFrame(glass.frame);
      glass.el.remove();
    }
    glass = place = null;
  };

  return {
    show(finger, at, scale) {
      if (!paint()) return hide();
      const isFirst = !glass;
      glass ??= open();
      if (!glass) return;
      place = { at, scale: typeof scale === 'number' ? { x: scale, y: scale } : scale };
      const { el, view, size, top } = glass;
      const stands = loupeAt(finger, size, { width: view.document.documentElement.clientWidth || view.innerWidth, height: view.innerHeight, top }, glass.side);
      glass.side = stands.side;
      el.style.left = `${Math.round(stands.x)}px`;
      el.style.top = `${Math.round(stands.y)}px`;
      if (isFirst) draw();
      // The application has yet to draw what it was just told of: painted in the frame that comes, once it has.
      glass.frame ||= view.requestAnimationFrame(() => {
        if (glass) glass.frame = 0;
        draw();
      });
    },
    hide,
  };
}

/** What a part does with a finger's press, seen through a loupe while it drags. `place`: what is in its middle, in the frame's
 *  units, where that is not what is under the finger. */
export const throughLoupe = (taker: Taker, loupe: Loupe, surface: Surface, place: () => Point | null = () => null): Taker => ({
  ...taker,
  press(spot) {
    const grab = taker.press?.(spot) ?? null;
    if (!grab?.move || !spot.touch) return grab;
    // The application may end the gesture while it is told of a move: the glass then stays away.
    let isDone = false;
    return {
      ...grab,
      move(to, gesture) {
        grab.move!(to, gesture);
        if (isDone) return;
        const now = surface.drawn();
        if (now) loupe.show(toPage(to.px, now.area), place() ?? to.at, { x: now.place.scale * now.area.scaleX, y: now.place.scale * now.area.scaleY });
      },
      done() {
        isDone = true;
        loupe.hide();
        grab.done?.();
      },
    };
  },
});

/**
 * A loupe for a point of your own that a finger moves over a picture. `SelectionBox`, `TurnHandle` and `Handle` have one of
 * their own (`loupe`). `stands`: an element of the picture, whose theme it takes. `paint`: left out, it never shows. Show it
 * at every move of a finger, and hide it as the finger lifts or the gesture is taken back; it goes with the part as well. It
 * is for the eye alone: a reader hears nothing of it.
 */
export function useLoupe(stands: RefObject<Element | null>, paint?: LoupePaint): Loupe {
  const latest = useRef(paint);
  latest.current = paint;
  const [loupe] = useState(() => createLoupe(() => stands.current, () => latest.current));
  useEffect(() => loupe.hide, [loupe]);
  return loupe;
}
