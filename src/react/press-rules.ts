// What a press on the picture does to what is chosen. One table, for a mouse, a pen and a finger; the selection asks it and
// decides nothing of this by itself.
//
//   the press is on                       keys   at the press    let go where it was   dragged
//   ------------------------------------  -----  --------------  --------------------  -------------------------------
//   a thing that is not chosen                   it alone                              it moves
//   a thing that is not chosen            ⇧      it, added                             everything chosen moves
//   the one thing chosen                                                               it moves
//   one of several chosen                                        it alone              everything chosen moves
//   a chosen thing                        ⇧                      taken out             everything chosen moves
//   the thing ⌘ chose there, once more    ⌘                      the one under it      it moves
//   the ground                                                   nothing is chosen     nothing (an area is drawn there)
//   the ground                            ⇧                                            nothing (an area that adds)
//   the ground, inside the chosen box                            nothing is chosen     everything chosen moves
//   the ground, inside the chosen box     ⇧                                            nothing (an area that adds)
//
// What the press is on: without ⌘ the outermost group, unless what is chosen is a thing in that group and lies there;
// with ⌘ the thing itself. A locked thing is the ground to a press, and a hidden one is not there. A group is never
// chosen beside a thing in it: adding the one lets go of the other.
//
// A finger may be the first of two, or a hold: what the table does at the press, a finger does as it lifts. It drags only
// what was chosen before it came down, from anywhere inside its box: another thing that lies over it there is a tap away.
import { distanceTo, type Point } from './canvas-math.ts';
import { outermost, type HitTest } from './hit-test.ts';

/** What was done to a selection: `ids` is always the whole of it after. `add` is what an area drawn with ⇧ does. */
export type HowChosen = 'replace' | 'add' | 'toggle';
export type Choice = { ids: string[]; how: HowChosen };

export type Pressed = {
  /** The thing the press is on; null on the ground. */
  id: string | null;
  /** The next one under it, where ⌘ is pressed on the same place again. */
  under?: string | null;
  selected: readonly string[];
  /** Those of the selection that hold this thing, or are in it. */
  kin?: readonly string[];
  /** Inside the box of what is chosen. */
  inside?: boolean;
  shift: boolean;
  touch: boolean;
};

export type PressRule = {
  /** Chosen at once. */
  press: Choice | null;
  /** Chosen when it is let go where it was. */
  tap: Choice | null;
  /** What a drag of it moves; null for nothing. */
  drag: readonly string[] | null;
};

export function pressRule({ id, under = null, selected, kin = [], inside = false, shift, touch }: Pressed): PressRule {
  const only = (one: string): Choice => ({ ids: [one], how: 'replace' });
  if (id === null) return shift ? { press: null, tap: null, drag: null } : { press: null, tap: { ids: [], how: 'replace' }, drag: inside ? selected : null };
  if (selected.includes(id)) {
    const tap: Choice | null = shift ? { ids: selected.filter((one) => one !== id), how: 'toggle' } : under !== null ? only(under) : selected.length > 1 ? only(id) : null;
    return { press: null, tap, drag: selected };
  }
  const choice: Choice = shift ? { ids: [...selected.filter((one) => !kin.includes(one)), id], how: 'toggle' } : only(id);
  return touch ? { press: null, tap: choice, drag: inside ? selected : null } : { press: choice, tap: null, drag: choice.ids };
}

/** Where a press landed, in the frame's units, and how near counts as on. */
export type PressAt = { at: Point; slack: number; command: boolean };

/** The thing a press is on, by the hit test: asked once. */
export function pressedThing(hit: HitTest, { at, slack, command }: PressAt, selected: readonly string[]): string | null {
  const id = hit.at(at, command, slack);
  if (id === null || hit.locked?.(id)) return null;
  if (command || selected.includes(id)) return id;
  const lies = (one: string): boolean => {
    const box = hit.boxOf(one);
    return box !== null && distanceTo(at, box) <= slack;
  };
  return selected.find((one) => outermost(hit, one) === id && lies(one)) ?? id;
}

/** What is under a thing where it is pressed: the next one down, and from the lowest the top one again. Null where nothing
 *  else is there, or the thing itself no longer is. */
export function thingUnder(hit: HitTest, { at, slack }: PressAt, id: string): string | null {
  const pile = (hit.under?.(at, slack) ?? []).filter((one) => !hit.locked?.(one));
  const place = pile.indexOf(id);
  return place < 0 || pile.length < 2 ? null : pile[(place + 1) % pile.length]!;
}

/** Whether one thing is in the other, at any depth. */
export function areKin(hit: HitTest, one: string, other: string): boolean {
  const holds = (group: string, id: string): boolean => {
    if (hit.membersOf) return hit.membersOf(group).includes(id);
    const seen = new Set<string>();
    for (let at = hit.parentOf?.(id); at != null && !seen.has(at); at = hit.parentOf?.(at)) {
      if (at === group) return true;
      seen.add(at);
    }
    return false;
  };
  return one !== other && (holds(one, other) || holds(other, one));
}
