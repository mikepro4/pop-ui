'use client';
// What a long press and a drag of the same pointer tell each other, so that one gesture has one meaning at each
// moment: a drag that has started stops a long press from firing, and a long press that has lifted a thing decides
// when the hold becomes a carry, which a drag that waits for the hold (afterHold) then takes. Kept by pointer id,
// outside React; every entry is removed when its pointer lifts, is cancelled, or its hook unmounts.

import { guardLift, type LiftGuard, type LiftGuardOptions } from './lift-guard.ts';

type Lifted = { x: number; y: number; slop: number; carried: boolean };

const lifted = new Map<number, Lifted>();
const dragging = new Set<number>();
/** Pointers whose hold a part answered itself (its own menu, its name): a page-wide recogniser leaves them alone. */
const answered = new Set<number>();

/** A part's own long press answered this pointer's hold. Forgotten when the pointer next goes down. */
export function markAnswered(pointerId: number): void {
  // Pointers that never come down again (each finger has its own id) are not kept for ever.
  if (answered.size > 16) answered.clear();
  answered.add(pointerId);
}

/** Whether a part answered this pointer's hold. */
export function wasAnswered(pointerId: number): boolean {
  return answered.has(pointerId);
}

/** A new press of this pointer: whatever answered its last hold is forgotten. */
export function forgetAnswer(pointerId: number): void {
  answered.delete(pointerId);
}

/** A long press has lifted the thing under this pointer, at (x, y) on the screen; travel past `slop` screen pixels from there is a carry. */
export function markLifted(pointerId: number, x: number, y: number, slop: number): void {
  lifted.set(pointerId, { x, y, slop, carried: false });
}

/**
 * Where the hold of this pointer stands at the point (x, y): 'none' (no lift), 'lifted' (held, not yet carried) or
 * 'carried'. The first caller to see the travel pass the slop marks it carried, so both hooks agree whatever order
 * they hear the move in.
 */
export function holdAt(pointerId: number, x: number, y: number): 'none' | 'lifted' | 'carried' {
  const hold = lifted.get(pointerId);
  if (!hold) return 'none';
  if (!hold.carried && Math.hypot(x - hold.x, y - hold.y) > hold.slop) hold.carried = true;
  return hold.carried ? 'carried' : 'lifted';
}

export function forgetLift(pointerId: number): void {
  lifted.delete(pointerId);
}

/** Calls `done` once, when a pointer next lifts or is cancelled anywhere in the window: a row a hold has lifted is drawn
 *  lifted until then. */
export function onceLifted(view: Window | null | undefined, done: () => void): void {
  const off = (): void => {
    view?.removeEventListener('pointerup', off, true);
    view?.removeEventListener('pointercancel', off, true);
    done();
  };
  view?.addEventListener('pointerup', off, true);
  view?.addEventListener('pointercancel', off, true);
}

/** A drag has started with this pointer: a long press of the same pointer must not fire. */
export function markDragging(pointerId: number, on: boolean): void {
  if (on) dragging.add(pointerId);
  else dragging.delete(pointerId);
}

export function isDragging(pointerId: number): boolean {
  return dragging.has(pointerId);
}

/**
 * After a long press of this pointer, still down: the release would otherwise press whatever the hold opened under
 * the finger. The lift guard's rules (lift-guard.ts): the lift's touchend is cancelled where it can be; otherwise the
 * one click after it is stopped wherever it lands; off at that click, the next press, or 80 ms after the pointer
 * lifts. `active()` says whether it is still on, and `off()` takes it off at once.
 *
 * So too for a press that takes away what it landed on or over (a dimmed page, an overlay), whose lift would press what
 * that uncovers: `when` then says, at the lift and again at its click, whether it has gone, and `on` is what it landed on.
 */
export function swallowNextClick(view: Window, pointerId: number, more?: Pick<LiftGuardOptions, 'when' | 'on'>): LiftGuard {
  return guardLift(view, { held: pointerId, ms: 80, ...more });
}
