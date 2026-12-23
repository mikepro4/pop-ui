// One gesture on the things of a picture, whoever makes it (a pointer, a finger, the keys) and whatever it does to them
// (move, resize, turn): it takes hold of them, tells the application as it goes, and ends in one commit or one cancel.
// It knows neither the page nor the pointer: SelectionBox and TurnHandle say where it goes, and draw where it is.
//
// The application stays the owner of what is held. Until it answers what it is told, the hand's own numbers are drawn;
// from its first answer on, what it gives (a limit, a grid of its own). When a thing goes, is locked or hidden, is
// changed by somebody else, or other things are chosen, the gesture is over there and then: all that is still its own to
// give is given back.
import { flushSync } from 'react-dom';
import { boxRound, isSameBox, sameIds, sameTurn, takeHold, watchHeld, type Boxes, type Hold } from './canvas-held.ts';
import { middleOf, type Box } from './canvas-math.ts';
import { isStill, sameTransform, undoing, type Held, type Transform } from './canvas-transform.ts';
import type { CommitHold } from './commit-hold.ts';
import type { HitTest } from './hit-test.ts';
import type { Commit } from './types.ts';

export type HandKind = 'move' | 'resize' | 'turn';

/** What React gave last: read when it is needed, never kept. */
export type HandGiven = {
  hit: HitTest;
  /** The box of each chosen thing as it is drawn at rest: as given, or as the hold has it. */
  boxes: Boxes;
  hold: CommitHold<Boxes>;
  chosen: readonly string[];
  label(kind: HandKind): string;
  onInput(transform: Transform, gesture: string): void;
  onCommit(commit: Commit<Transform>): unknown;
  onCancel(gesture: string, back: Transform): void;
  /** The end of a gesture, once the application has taken it: what was committed, and where it has its things. */
  say(kind: HandKind, transform: Transform, boxes: Boxes): void;
  /** Draws the part from what is given. Asked with a commit, it is the same drawing as the application's own. */
  redraw(): void;
};

/** Where what is held is drawn: the box round it, and the box of each thing as it stands in `of`, which is that same box,
 *  or the one they stood in at first (a move and a turn take them along whole). */
export type Standing = { box: Box; each: Boxes; of: Box };

export type Hand = {
  /** What is held; null at rest. */
  readonly held: Held | null;
  readonly kind: HandKind | null;
  /** What the last commit changed: asked after while the application may be late with it. */
  readonly last: readonly string[];
  /** Takes hold of those that are there and not locked; null when none is. `stop` ends the gesture from its other end;
   *  `mine` are selections that end nothing when they are given: what a press has chosen, before the application says so. */
  begin(kind: HandKind, ids: readonly string[], stop: () => void, mine?: readonly (readonly string[])[]): Held | null;
  /** Where the gesture is now, and the box by it: told once, however often it comes. */
  tell(transform: Transform, to: Box, gesture: string): void;
  /** Let go of: one commit; or given back, where it is where it began. */
  finish(gesture: string): void;
  /** One cancel, where anything was told. */
  giveBack(gesture: string): void;
  standing(): Standing | null;
  /** After each drawing of React's: looks at what is given now. */
  drawn(): void;
};

type Run = Hold & {
  kind: HandKind;
  /** Everything's box as it was drawn when it began, and what a cancel hands back. */
  rest: Boxes;
  back: () => Boxes;
  mine: readonly (readonly string[])[];
  /** Those in it that were hidden, or locked, when they were taken hold of: they go with their group. */
  unseen: ReadonlySet<string>;
  fixed: ReadonlySet<string>;
  told: Transform | null;
  to: Box;
  /** The application answers what it is told. */
  answered: boolean;
  /** It is being told now; React has drawn since. */
  telling: boolean;
  redrawn: boolean;
  stop: () => void;
};

/** How long after a commit its end is still said, where an application takes its time over it (ms). */
const SAID_WITHIN = 1000;

/** `paint` draws what `standing` says, outside React: as a gesture takes hold, and as it is told. */
export function createHand(read: () => HandGiven, paint: () => void): Hand {
  const watch = watchHeld();
  let run: Run | null = null;
  let last: readonly string[] = [];
  /** A commit whose end is still to be said. */
  let due: { kind: HandKind; value: Transform; leaves: readonly string[]; before: Boxes; until: number } | null = null;

  const given = (ids: readonly string[]): Boxes => {
    const { hit } = read();
    const boxes: Record<string, Box> = {};
    for (const id of ids) {
      const box = hit.boxOf(id);
      if (box) boxes[id] = box;
    }
    return boxes;
  };
  const isThere = ({ leaves, held, unseen, fixed }: Run, now: Boxes): boolean => {
    const { hit } = read();
    return leaves.every((id) => now[id] && (unseen.has(id) || !hit.hidden?.(id))) && ![...held.ids, ...leaves].some((id) => !fixed.has(id) && hit.locked?.(id));
  };

  /** Whether what goes round has no box of the application's that turns with it, given as `each` now: several, or a group
   *  whose box is only what is round its things. That box is upright, and would breathe under the hand. */
  const isUpright = ({ held, leaves }: Run, each: Boxes): boolean => {
    const hasTurned = (now: Boxes) => (id: string): boolean => !sameTurn(now[id]?.turn, held.boxes[id]!.turn);
    return held.ids.length > 1 || (!held.ids.some(hasTurned(each)) && leaves.some(hasTurned(given(leaves))));
  };

  const hand: Hand = {
    get held() {
      return run?.held ?? null;
    },
    get kind() {
      return run?.kind ?? null;
    },
    get last() {
      return last;
    },
    begin(kind, ids, stop, mine = []) {
      const { hit, boxes, hold, chosen } = read();
      const taken = takeHold(hit, ids, (id) => boxes[id] ?? hit.boxOf(id));
      if (!taken) return null;
      const { held, leaves } = taken;
      watch.begin([held.boxes, given(leaves), ...hold.behind()]);
      due = null;
      run = {
        ...taken,
        kind,
        rest: boxes,
        back: hold.start(boxes),
        mine: [chosen, ...mine],
        unseen: new Set(leaves.filter((id) => hit.hidden?.(id))),
        fixed: new Set(leaves.filter((id) => hit.locked?.(id))),
        told: null,
        to: held.box,
        answered: false,
        telling: false,
        redrawn: false,
        stop,
      };
      paint();
      return held;
    },
    tell(transform, to, gesture) {
      const r = run;
      if (!r || (r.told ? sameTransform(r.told, transform) : isStill(transform))) return;
      Object.assign(r, { told: transform, to, telling: true, redrawn: false });
      watch.told(transform.boxes!);
      // What the application draws for it is drawn in this same frame: the picture and the box are never apart.
      flushSync(() => read().onInput(transform, gesture));
      r.telling = false;
      if (run === r && !r.redrawn) paint();
    },
    finish(gesture) {
      const r = run;
      const value = r?.told;
      if (!r || !value || isStill(value) || !isThere(r, given(r.leaves))) return hand.giveBack(gesture);
      run = null;
      const { hold, label, onCommit, redraw } = read();
      const { kind, held, leaves, rest } = r;
      hold.keep({ value: { ...rest, ...value.boxes }, from: rest });
      last = Object.keys(held.boxes);
      due = { kind, value, leaves, before: held.boxes, until: performance.now() + SAID_WITHIN };
      const answer = onCommit({ value, from: undoing(value, held), gesture, label: label(kind) });
      hold.answer(answer);
      if (answer === false) due = null;
      redraw();
    },
    giveBack(gesture) {
      const r = run;
      if (!r) return;
      run = null;
      const { hit, onCancel, redraw } = read();
      const { held, leaves, told, back } = r;
      if (told) {
        // What is gone, or somebody else's by now, is not given back; nor a group it is in.
        const now = given(leaves);
        const lost = new Set([...leaves.filter((id) => !now[id]), ...watch.others(now)]);
        const isOurs = (id: string): boolean => !lost.has(id) && !hit.membersOf?.(id).some((one) => lost.has(one));
        const boxes = Object.fromEntries(Object.entries({ ...held.boxes, ...back() }).filter(([id]) => id in held.boxes && isOurs(id)));
        onCancel(gesture, { ids: held.ids.filter((id) => id in boxes), dx: 0, dy: 0, sx: 1, sy: 1, turn: 0, pivot: middleOf(held.box), boxes });
      }
      redraw();
    },
    standing() {
      if (!run) return null;
      const { held, told, to, kind, answered } = run;
      const each = answered ? given(held.ids) : null;
      if (each && !(kind === 'turn' && isUpright(run, each))) {
        const box = boxRound(held.ids, each) ?? to;
        return { box, each, of: box };
      }
      return kind === 'resize' && told ? { box: to, each: told.boxes!, of: to } : { box: to, each: held.boxes, of: held.box };
    },
    drawn() {
      const r = run;
      if (r) {
        r.redrawn = true;
        const now = given(r.leaves);
        const { chosen } = read();
        const whose = r.mine.some((ids) => sameIds(ids, chosen)) && isThere(r, now) ? watch.read(now, r.telling) : null;
        if (!whose) r.stop();
        else if (whose === 'answer') r.answered = true;
      } else if (due) {
        const { kind, value, leaves, before, until } = due;
        const now = given([...leaves, ...value.ids]);
        const taken = given(leaves);
        const isTaken = leaves.some((id) => taken[id] && !isSameBox(taken[id], before[id]!)) && !watch.isPassing(taken);
        if (isTaken || performance.now() > until) due = null;
        if (isTaken) read().say(kind, value, now);
      }
    },
  };
  return hand;
}
