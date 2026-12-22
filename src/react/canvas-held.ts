// What a gesture has hold of, and whose a change of it is. While things are held the application gives them back as it
// likes: not at all until the commit, or as it was told, or late, or kept to a limit or a grid of its own. Somebody else
// may change them too (another person, an undo), and then the hand no longer has what it took: that gesture is over. The
// two are told apart here, by the boxes alone:
//
//   given while it is being told           its own answer, whatever it is
//   as it was before, or as it was told    its own, now or late
//   anything else                          somebody else's; but from an application that answers late, only what lies
//                                          farther from the way the things have gone than that way is long (a limit
//                                          it keeps them to, or a grid, is told no sooner than the rest)
import { boundsOf, type Box } from './canvas-math.ts';
import type { Held } from './canvas-transform.ts';
import type { HitTest } from './hit-test.ts';

/** Things' boxes, by id. */
export type Boxes = Readonly<Record<string, Box>>;

/** A box kept in shares, or in a group's own axes, comes back with the dust of the way there. */
const DUST = 1e-6;
const near = (a: number, b: number): boolean => Math.abs(a - b) < DUST;
const sameTurn = (a = 0, b = 0): boolean => near((((a - b) % 360) + 540) % 360, 180);
/** Whether two boxes are one: 370° is 10°, and dust is nothing. */
export const isSameBox = (a: Box, b: Box): boolean => a === b || (near(a.x, b.x) && near(a.y, b.y) && near(a.w, b.w) && near(a.h, b.h) && sameTurn(a.turn, b.turn));

/** The box round things: one thing's own, turned as it is; the upright one round several. */
export const boxRound = (ids: readonly string[], boxes: Boxes): Box | null => (ids.length === 1 ? (boxes[ids[0]!] ?? null) : boundsOf(ids.flatMap((id) => boxes[id] ?? [])));

/** What is in hand, and what of it says whether somebody else has changed it: a group's box is what is in it, and an
 *  application may work it out in another way. */
export type Hold = { held: Held; leaves: readonly string[] };

/** Takes hold of things: those that are there and not locked, once each (a thing in a chosen group goes with it), and
 *  everything in them. Null when nothing is left. */
export function takeHold(hit: HitTest, ids: readonly string[], boxOf: (id: string) => Box | null): Hold | null {
  const within = (id: string): readonly string[] => hit.membersOf?.(id) ?? [];
  const carried = new Set(ids.flatMap(within));
  const boxes: Record<string, Box> = {};
  const [own, leaves]: [string[], string[]] = [[], []];
  for (const id of ids) {
    const box = carried.has(id) || hit.locked?.(id) ? null : boxOf(id);
    if (!box) continue;
    own.push(id);
    boxes[id] = box;
    const members = within(id);
    if (!members.length) leaves.push(id);
    for (const member of members) {
      const its = boxOf(member);
      if (!its) continue;
      boxes[member] = its;
      if (!within(member).length) leaves.push(member);
    }
  }
  const box = boxRound(own, boxes);
  return box && { held: { ids: own, box, boxes }, leaves };
}

export type Watch = {
  /** The application is told of these. */
  told(boxes: Boxes): void;
  /** Whether what it gives now is its own doing; `answering`: it gave it as it was being told. */
  own(given: Boxes, answering: boolean): boolean;
};

/** So many of the last tellings may still come back: two seconds of them. */
const KEPT = 120;

/** Watches things from the start of a gesture: `began` is every box they may be given at then. */
export function watchHeld(began: readonly Boxes[]): Watch {
  const known: Boxes[] = [...began];
  /** How the application has answered so far: as it is told, or later. */
  let answers: 'at once' | 'late' | null = null;
  const keep = (boxes: Boxes): void => {
    known.push(boxes);
    if (known.length > began.length + KEPT) known.splice(began.length, 1);
  };
  const isIn = (all: readonly Boxes[], id: string, box: Box): boolean => {
    for (let i = all.length - 1; i >= 0; i -= 1) {
      const one = all[i]![id];
      if (one && isSameBox(one, box)) return true;
    }
    return false;
  };
  /** Between the least and the most a number has been, or as far beyond them again. */
  const alongTheWay = (id: string, box: Box): boolean =>
    (['x', 'y', 'w', 'h', 'turn'] as const).every((side) => {
      const been = known.flatMap((boxes) => boxes[id]?.[side] ?? []);
      const [least, most, is] = [Math.min(...been, Infinity), Math.max(...been, -Infinity), box[side] ?? 0];
      return been.length === 0 ? near(is, 0) : is >= least - (most - least) - DUST && is <= most + (most - least) + DUST;
    });
  return {
    told: keep,
    own(given, answering) {
      const ids = Object.keys(given);
      const changed = ids.some((id) => !isIn(began, id, given[id]!));
      if (ids.every((id) => isIn(known, id, given[id]!))) {
        if (changed) answers ??= answering ? 'at once' : 'late';
        return true;
      }
      if (answering) {
        answers = 'at once';
        keep(given);
        return true;
      }
      return answers === 'late' && ids.every((id) => alongTheWay(id, given[id]!));
    },
  };
}
