// What a group's room makes of its docked panels, as plain arithmetic: no DOM and no React, so a server, a test and
// a browser get the same answer, and the editor's shell can ask it of its own width before its groups are drawn.
//
// The room is read as a ladder of steps, widest first:
//   0          every panel at rest
//   1          every panel at its least
//   1 + k      the first k panels of the fold order on their rails, the others back at rest
// and past the last, "over": not even every rail leaves the fill its least. A group stands on the first step whose
// need fits its length. Its state changes only when that step changes, never per pixel.

export type DockSize = { id: string; min: number; max: number; rest: number };

export type RoomOf = {
  /** The docked panels, in the order they fold. */
  docks: readonly DockSize[];
  /** Between two neighbours (the panels and the fill). */
  gap: number;
  /** What the fill must keep along the group's direction, its air included. */
  least: number;
  /** A folded panel's width (its rail). */
  rail: number;
};

/** A panel's size and fold. */
export type DockShape = { size: number; folded: boolean };

/** The last step there is (every panel on its rail); one more is "over". */
export function lastStep(room: RoomOf): number {
  return room.docks.length === 0 ? 0 : room.docks.length + 1;
}

/** Each panel's size and fold on a step. Past the last step, the last step's. */
export function shapeAt(room: RoomOf, step: number): Record<string, DockShape> {
  const at = Math.min(step, lastStep(room));
  const railed = at >= 2 ? at - 1 : 0;
  const out: Record<string, DockShape> = {};
  room.docks.forEach((dock, index) => {
    const folded = index < railed;
    const size = at === 1 ? dock.min : dock.rest;
    out[dock.id] = { size, folded };
  });
  return out;
}

/** The length a step needs: every panel as that step draws it, the gaps between all the parts, and the fill's least. */
export function needAt(room: RoomOf, step: number): number {
  const shape = shapeAt(room, step);
  let need = room.least + room.gap * room.docks.length;
  for (const dock of room.docks) {
    const one = shape[dock.id];
    need += one?.folded ? room.rail : (one?.size ?? dock.rest);
  }
  return need;
}

/** The step a length stands on: the first whose need fits it, or lastStep + 1 ("over") when none does. */
export function stepFor(room: RoomOf, length: number): number {
  const last = lastStep(room);
  for (let step = 0; step <= last; step += 1) if (needAt(room, step) <= length) return step;
  return last + 1;
}

/** The lengths at which the step changes, widest first: each step's need. A length under the last is "over". */
export function boundsOf(room: RoomOf): number[] {
  const out: number[] = [];
  for (let step = 0; step <= lastStep(room); step += 1) out.push(needAt(room, step));
  return out;
}

/** A size held to a panel's least and most. */
export function heldTo(size: number, dock: Pick<DockSize, 'min' | 'max'>): number {
  return Math.min(dock.max, Math.max(dock.min, size));
}

/** Under this many pixels of its own width an editor's frame takes the phone's form (the shell, and a bar alone). */
export const PHONE_UNDER = 640;
/** And under a finger under this many of its own height: a phone turned. */
export const PHONE_SHORT = 500;
