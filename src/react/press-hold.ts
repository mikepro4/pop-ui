'use client';
// A finger held still on a part for 450 ms (less than 8 px of travel): its long press, which opens the part's menu or
// shows its name. Only a finger: a mouse has its right click. The click that follows the lift is swallowed, so the
// long press does not also press the part. Kept small and inside the package; the public long-press hook takes its
// place where both exist.
import { useEffect, useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';

export type HoldHandlers = {
  onPointerDown(event: ReactPointerEvent<HTMLElement>): void;
  onPointerMove(event: ReactPointerEvent<HTMLElement>): void;
  onPointerUp(event: ReactPointerEvent<HTMLElement>): void;
  onPointerCancel(event: ReactPointerEvent<HTMLElement>): void;
  onClickCapture(event: ReactMouseEvent<HTMLElement>): void;
};

export const HOLD_MS = 450;
const SLOP = 8;

/** Handlers that call `onHold` after a finger rests HOLD_MS on the element; nothing when `onHold` is undefined. */
export function usePressHold(onHold: ((at: { x: number; y: number }) => void) | undefined): HoldHandlers | null {
  const live = useRef<{ id: number; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const held = useRef(false);
  const latest = useRef(onHold);
  latest.current = onHold;

  const stop = (): void => {
    if (live.current) clearTimeout(live.current.timer);
    live.current = null;
  };
  useEffect(() => stop, []);
  if (!onHold) return null;
  return {
    onPointerDown: (event) => {
      held.current = false;
      if (event.pointerType !== 'touch') return;
      stop();
      const at = { x: event.clientX, y: event.clientY };
      live.current = {
        id: event.pointerId,
        ...at,
        timer: setTimeout(() => {
          live.current = null;
          held.current = true;
          latest.current?.(at);
        }, HOLD_MS),
      };
    },
    onPointerMove: (event) => {
      const s = live.current;
      if (s && s.id === event.pointerId && Math.hypot(event.clientX - s.x, event.clientY - s.y) > SLOP) stop();
    },
    onPointerUp: () => stop(),
    onPointerCancel: () => stop(),
    onClickCapture: (event) => {
      if (!held.current) return;
      held.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
