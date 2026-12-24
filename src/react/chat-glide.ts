// How a chat's window goes from one place to another: its place and its size in one movement.
//
// The page changes at once. The window's root stands where it now belongs, and whatever reads it reads the new numbers
// from then on; what moves is the frame drawn in it, which sets off from where the window was last seen and comes to
// rest in the root. So a window that is sent on, or taken hold of, while it is still under way goes on from there.
import type { ChatPlace } from './chat-place.ts';

/** How many of the page's pixels one of the root's own is: a window may be drawn at a scale. */
function scaleOf(root: HTMLElement, box: DOMRect): number {
  return root.offsetWidth > 0 && box.width > 0 ? box.width / root.offsetWidth : 1;
}

/** Something seen in the page, from the root's top left and in the root's own pixels. */
export function seenIn(root: HTMLElement, seen: DOMRect): ChatPlace {
  const box = root.getBoundingClientRect();
  const k = scaleOf(root, box);
  return { x: (seen.left - box.left) / k, y: (seen.top - box.top) / k, w: seen.width / k, h: seen.height / k };
}

/** How long, in milliseconds, a token of time is where `el` stands: "0.36s" and "360ms" are one. */
export function durationOf(el: HTMLElement, token: string): number {
  const said = el.ownerDocument.defaultView?.getComputedStyle(el).getPropertyValue(token).trim() ?? '';
  return (Number.parseFloat(said) || 0) * (/[\d.]s$/.test(said) ? 1000 : 1);
}

/** Two numbers a person cannot tell apart on a screen. */
const alike = (a: number, b: number): boolean => Math.abs(a - b) < 0.5;

export type Glide = {
  /** The window becomes another size on its way. */
  sized: boolean;
  /** Ends it where it was going, at once. */
  stop(): void;
};

/**
 * Sends the frame from where it was seen (`from`) to where it is at rest in its root. Null where there is nothing to
 * see: it is there already, less motion was asked for, or the page cannot move it.
 */
export function glide(root: HTMLElement, frame: HTMLElement, from: DOMRect, ended: () => void): Glide | null {
  const ms = durationOf(root, '--pu-chat-move');
  if (!(ms > 0) || typeof frame.animate !== 'function') return null;
  const start = seenIn(root, from);
  const rest = seenIn(root, frame.getBoundingClientRect());
  const sized = !alike(start.w, rest.w) || !alike(start.h, rest.h);
  if (!sized && alike(start.x, rest.x) && alike(start.y, rest.y)) return null;
  const easing = root.ownerDocument.defaultView!.getComputedStyle(root).getPropertyValue('--pu-ease-out').trim() || 'ease-out';
  const at = (place: ChatPlace): Keyframe => ({ left: `${place.x}px`, top: `${place.y}px`, width: `${place.w}px`, height: `${place.h}px` });
  // Folded, the root is as tall as what stands in it, and the frame leaves it for as long as it moves: its height is
  // held, so that what stands over the field stays there.
  const height = root.style.height;
  root.style.height = `${root.offsetHeight}px`;
  root.setAttribute('data-moving', sized ? 'size' : 'place');
  const animation = frame.animate([at(start), at(rest)], { duration: ms, easing });
  let over = false;
  const stop = (): void => {
    if (over) return;
    over = true;
    animation.onfinish = null;
    animation.cancel();
    root.style.height = height;
    root.removeAttribute('data-moving');
  };
  animation.onfinish = () => {
    stop();
    ended();
  };
  return { sized, stop };
}
