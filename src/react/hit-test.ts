// What is where, on a picture POP UI does not draw. The application answers these questions from its own model (a canvas,
// WebGL, SVG or plain elements); a selection asks them at a press, at the start of a drag and when it places its box. What
// is at a point is never asked for a move, so that answer may take real work; the box of what is held, and whether it is
// locked or hidden, is asked once for each input the application draws. For things that are boxes the answers are ready made.
import { boundsOf, distanceTo, boxHolds, boxesOverlap, type Box, type Point } from './canvas-math.ts';

export type { Box, Point } from './canvas-math.ts';

/** What the application says of its picture. Every number is in the frame's units, never in the screen's pixels. */
export interface HitTest {
  /**
   * The thing a press at the point takes, or null for the ground. It is the top one there, or one within `slack` of the
   * point. With `deep`, the thing itself, through groups; without, the outermost group it is in that has not been gone
   * into. A locked thing answered is not chosen by the press: answer it only where nothing else is.
   */
  at(point: Point, deep: boolean, slack: number): string | null;
  /** A thing's box, its turn told, or null for one that is no longer there. */
  boxOf(id: string): Box | null;
  /** The things an area touches, or wholly holds. The things themselves, not their groups. */
  within(area: Box, how: 'touch' | 'contain'): string[];
  /** Every thing at the point (or within `slack` of it), the top one first: what ⌘ goes down through, press by press. */
  under?(point: Point, slack?: number): readonly string[];
  /** The group a thing is in, while that group has not been gone into; else null. */
  parentOf?(id: string): string | null;
  locked?(id: string): boolean;
  /** Whether a thing is not seen now. One may be chosen all the same, in a list; hidden while a hand has it, it is let go of. */
  hidden?(id: string): boolean;
  /** Everything a group holds, at every depth: where a gesture leaves each is told with it (`Transform.boxes`). */
  membersOf?(id: string): readonly string[];
  /** What a thing is called, for a reader: "Title". */
  nameOf?(id: string): string;
  /** The thing ⇥ goes to from this one, or ⇧ ⇥ (`back`): its next neighbour in the same group. Null leaves the picture. */
  nextOf?(id: string, back: boolean): string | null;
}

/** A thing that is a box, for `createBoxHitTest`. One that others name as their `parent` is their group: it is found
 *  through them, and its own box may be left out of the list. Locked and hidden, it is so for all it holds. */
export type BoxThing = { id: string; box: Box; parent?: string; locked?: boolean; hidden?: boolean; name?: string };

export type BoxHitOptions = {
  /** The group that has been gone into: its members are taken one by one, and no group round it is taken again. */
  entered?: string | null;
};

/** The outermost group a thing is in that has not been gone into, or the thing itself. */
export function outermost(hit: Pick<HitTest, 'parentOf'>, id: string): string {
  const seen = new Set<string>();
  for (let at = id; ; ) {
    const parent = hit.parentOf?.(at);
    if (parent == null || seen.has(parent)) return at;
    seen.add(parent);
    at = parent;
  }
}

/** The answers of a list of boxes, the last on top. Give a new list when the things change: nothing is kept in step. */
export function createBoxHitTest(things: readonly BoxThing[], options: BoxHitOptions = {}): Required<HitTest> {
  const known = new Map<string, BoxThing>();
  const held = new Map<string, BoxThing[]>();
  for (const thing of things) {
    known.set(thing.id, thing);
    if (thing.parent === undefined) continue;
    const mates = held.get(thing.parent);
    if (mates) mates.push(thing);
    else held.set(thing.parent, [thing]);
  }
  /** From a thing outwards, itself first; a group that is in itself ends the walk. */
  function* round(id: string): Generator<string> {
    const seen = new Set<string>();
    for (let at: string | undefined = id; at !== undefined && !seen.has(at); at = known.get(at)?.parent) {
      seen.add(at);
      yield at;
    }
  }
  const any = (id: string, is: 'locked' | 'hidden'): boolean => {
    for (const at of round(id)) if (known.get(at)?.[is]) return true;
    return false;
  };
  const gone = new Set(options.entered == null ? [] : round(options.entered));
  /** What can be pressed: the things that hold no others and are seen, the top one first. */
  let seen: { id: string; box: Box; locked: boolean }[] | undefined;
  const pressed = (): NonNullable<typeof seen> =>
    (seen ??= things.filter((one) => !held.has(one.id) && !any(one.id, 'hidden')).map((one) => ({ id: one.id, box: one.box, locked: any(one.id, 'locked') })).reverse());
  /** Whether a point is on a box. One thinner than the slack is taken as wide as it. */
  const on = (point: Point, box: Box, slack: number): boolean => distanceTo(point, box) <= Math.max(0, slack - Math.min(box.w, box.h) / 2);

  const members = (id: string): string[] => {
    const all = new Set<string>();
    const walk = (at: string): void => {
      for (const one of held.get(at) ?? [])
        if (one.id !== id && !all.has(one.id)) {
          all.add(one.id);
          walk(one.id);
        }
    };
    walk(id);
    return [...all];
  };
  const boxes = new Map<string, Box | null>();
  /** What stands in no group, in the list's order: a group whose own box was left out of it where the first thing in it is. */
  const outer = (): string[] => [...new Set(things.flatMap(({ id, parent }) => (parent === undefined ? [id] : known.has(parent) ? [] : [parent])))];

  const hit: Required<HitTest> = {
    at(point, deep, slack) {
      // What is under the point itself comes before what is only near it, and of those the nearest: with a finger's slack
      // a press well inside one thing is never taken by its neighbour's edge. One thinner than the slack is found beside
      // itself too, over a picture say; of two such ones the nearer is meant. A locked one only where nothing else is.
      let best: { id: string; far: number; rank: number } | null = null;
      for (const { id, box, locked } of pressed()) {
        const far = distanceTo(point, box);
        if (far > slack) continue;
        const rank = (locked ? 2 : 0) + (on(point, box, slack) ? 0 : 1);
        const isThin = Math.min(box.w, box.h) / 2 < slack;
        if (!best || rank < best.rank || (rank === best.rank && (rank % 2 === 1 || isThin) && far < best.far)) best = { id, far, rank };
        if (rank === 0 && far === 0) break;
      }
      // Only a locked one there: it is answered itself, for its group is not locked and would be taken by it.
      return best && (deep || best.rank >= 2 ? best.id : outermost(hit, best.id));
    },
    boxOf(id) {
      let box = boxes.get(id);
      if (box === undefined) {
        box = known.get(id)?.box ?? boundsOf(members(id).flatMap((one) => (held.has(one) ? [] : [known.get(one)!.box])));
        boxes.set(id, box);
      }
      return box;
    },
    within: (area, how) => pressed().filter(({ box }) => (how === 'contain' ? boxHolds(area, box) : boxesOverlap(area, box))).map(({ id }) => id).reverse(),
    under: (point, slack = 0) => pressed().filter(({ box }) => on(point, box, slack)).map(({ id }) => id),
    parentOf(id) {
      const parent = known.get(id)?.parent;
      return parent === undefined || gone.has(parent) ? null : parent;
    },
    locked: (id) => any(id, 'locked'),
    hidden: (id) => any(id, 'hidden'),
    membersOf: members,
    nameOf: (id) => known.get(id)?.name ?? '',
    nextOf(id, back) {
      const parent = known.get(id)?.parent;
      const mates = (parent === undefined ? outer() : held.get(parent)!.map((one) => one.id)).filter((one) => one === id || !(any(one, 'locked') || any(one, 'hidden')));
      return mates[mates.indexOf(id) + (back ? -1 : 1)] ?? null;
    },
  };
  return hit;
}
