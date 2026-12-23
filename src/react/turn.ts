'use client';
// The turn of a round dial: the value moves by the angle the hand turns about the dial's middle since the press,
// followed past half a round either way, so a whole circle of the hand is 360. ⌥ turns a tenth as far; ⇧ holds it to
// `snap`. The beginning, the end, the cancel and the rounding are useValue's; only a part that turns (Angle) hands this
// in, so a value that does not turn takes in none of it.
import { goRound, nextMark } from './sums.ts';
import { createPointerDrag, type PointerDrag } from './use-pointer-drag.ts';
import type { DragKit, ValueCore } from './use-value.ts';

/** Nearer the middle of a dial than this (px of its own), the pointer has no direction: it turns nothing there. */
const TURN_FROM = 3;

export type TurnWays = {
  /** What ⇧ holds a turn to; 0 (or less): nothing, a turn with ⇧ is free. */
  snap: () => number;
  /** At each move: whether ⇧ holds it to `snap`; null when the turn ends. */
  turning: (held: boolean | null) => void;
};

/** What a value that turns hands to useValue. Kept for the life of the part: `ways` is read as it is needed. */
export function turnCore(ways: TurnWays): Pick<ValueCore, 'turn' | 'leap'> {
  return {
    leap: (at, direction) => (ways.snap() > 0 ? nextMark(at, direction, ways.snap()) : undefined),
    turn: (kit) => createTurn(kit, ways),
  };
}

function createTurn(kit: DragKit, ways: TurnWays): PointerDrag {
  const hand = { x: 0, y: 0, middleX: 0, middleY: 0, scale: 1, last: null as number | null, turned: 0 };
  /** The pointer is at (x, y) from the middle, in the dial's own pixels: what it has turned by since it was last read. */
  const follow = (x: number, y: number): void => {
    if (Math.hypot(x, y) < TURN_FROM) {
      hand.last = null;
      return;
    }
    const at = (Math.atan2(y, x) * 180) / Math.PI;
    if (hand.last !== null) hand.turned += goRound(at - hand.last, -180, 180);
    hand.last = at;
  };
  const place = (event: PointerEvent): [number, number] => [(event.clientX - hand.x) / hand.scale - hand.middleX, (event.clientY - hand.y) / hand.scale - hand.middleY];
  const drag = createPointerDrag(
    () => ({
      units: 'px',
      disabled: kit.off(),
      onStart: (at) => kit.begin(at),
      onMove: (at) => {
        const run = kit.running();
        if (!run) return;
        follow(at.x - hand.middleX, at.y - hand.middleY);
        kit.rebase(run, at, hand.turned);
        const step = kit.step();
        const snap = ways.snap();
        const fine = Math.min(1, run.factor);
        const by = (hand.turned - run.baseAt) * fine;
        const held = at.shiftKey && snap > 0;
        ways.turning(held);
        kit.move(run, held ? Math.round((run.base + by) / snap) * snap : run.base + Math.round(by / (step * fine)) * step * fine);
      },
      onEnd: (_at, moved) => {
        ways.turning(null);
        if (moved) kit.end();
      },
      onCancel: (gesture) => {
        ways.turning(null);
        kit.cancelled(gesture);
      },
      // A hold that was answered turns nothing.
      onLapse: () => {},
    }),
    'drag',
    kit.first,
  );
  return {
    ...drag,
    press: (event, element) => {
      if (event.button === 0 && !kit.running()) {
        const box = element.getBoundingClientRect();
        const width = element.offsetWidth || box.width;
        const height = element.offsetHeight || box.height;
        Object.assign(hand, { x: box.left, y: box.top, middleX: width / 2, middleY: height / 2, scale: width > 0 && box.width > 0 ? box.width / width : 1, last: null, turned: 0 });
        follow(...place(event));
      }
      drag.press(event, element);
    },
    move: (event) => {
      // Every move is read as it comes, not once a frame: a fast hand on a slow page still turns the way it went.
      if (kit.running()) follow(...place(event));
      drag.move(event);
    },
  };
}
