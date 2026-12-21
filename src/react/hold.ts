'use client';
// What a long press and a drag of the same pointer tell each other, so that one gesture has one meaning at each
// moment: a drag that has started stops a long press from firing, and a long press that has lifted a thing decides
// when the hold becomes a carry, which a drag that waits for the hold (afterHold) then takes. Kept by pointer id,
// outside React; every entry is removed when its pointer lifts, is cancelled, or its hook unmounts.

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

/** A drag has started with this pointer: a long press of the same pointer must not fire. */
export function markDragging(pointerId: number, on: boolean): void {
  if (on) dragging.add(pointerId);
  else dragging.delete(pointerId);
}

export function isDragging(pointerId: number): boolean {
  return dragging.has(pointerId);
}

/**
 * Stops the next click anywhere in `view`, once: the release after a long press would otherwise press whatever the
 * hold opened under the finger. Taken off 80 ms after the pointer lifts; `active()` says whether it is still on, and
 * `off()` takes it off at once.
 */
export function swallowNextClick(view: Window, pointerId: number): { off(): void; active(): boolean } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let on = true;
  const swallow = (event: Event): void => {
    event.stopPropagation();
    event.preventDefault();
    off();
  };
  let waiting = true;
  const stopWaiting = (): void => {
    if (!waiting) return;
    waiting = false;
    view.removeEventListener('pointerup', released, true);
    view.removeEventListener('pointercancel', released, true);
  };
  const released = (event: PointerEvent): void => {
    if (event.pointerId !== pointerId) return;
    stopWaiting();
    timer = setTimeout(off, 80);
  };
  const off = (): void => {
    if (!on) return;
    on = false;
    clearTimeout(timer);
    view.removeEventListener('click', swallow, true);
    stopWaiting();
  };
  view.addEventListener('click', swallow, true);
  view.addEventListener('pointerup', released, true);
  view.addEventListener('pointercancel', released, true);
  return { off, active: () => on };
}
