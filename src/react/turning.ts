// Turning things: a hand that goes round a point from where it pressed, and keys that turn by whole degrees. SelectionBox
// and TurnHandle share it, each with its own way of holding what is turned.
//
// The angle is the one it had at the press and what the hand has gone round since, as many times as it likes: 370° stays
// 370°. A Mac never says that an arrow was let go of while ⌘ is down, so a step of ⌥ ⌘ ↑ is over when any of its keys is,
// or when one is pressed again.
import { flushSync } from 'react-dom';
import { clean, type Point } from './canvas-math.ts';
import type { CanvasKit } from './canvas-context.ts';
import { cursorOf, type Grip } from './canvas-grips.ts';
import type { Cursor, Grab } from './canvas-press.ts';
import { sweepRound, turnTo } from './canvas-transform.ts';
import { nextGesture } from './gesture.ts';
import { keySteps } from './key-steps.ts';
import { matchKeys, platformOf } from './match-keys.ts';
import { drawTurnCursors } from './turn-cursor.ts';

/** What is turned, by the part that holds it. */
export type Turned = {
  /** Takes hold of it: how it is turned, in degrees, and the point it goes round. Null where there is nothing to turn. */
  begin(stop: () => void): { turn: number; about: Point } | null;
  tell(turn: number, gesture: string): void;
  finish(gesture: string): void;
  giveBack(gesture: string): void;
  /** How it is drawn now. */
  now(): number;
  /** The steps ⇧ keeps to, in degrees. */
  step(): number;
};

export type Turning = {
  /** The turning arrow over a zone, as the box is drawn now. */
  cursor(grip: Grip): Cursor;
  /** What a press on a zone or on the knob does. */
  grab(grip: Grip): Grab;
  /** Back to upright, in one commit. */
  reset(): void;
  /** A key pressed: whether it is one of these. `plain`: the knob's own, the arrows alone. */
  key(event: KeyboardEvent, plain?: boolean): boolean;
  released(event: KeyboardEvent): void;
  /** Ends what the keys have in hand: with its commit, or given back (whether there was any). */
  leave(): void;
  cancel(): boolean;
};

/** Nearer than this to the point it goes round a hand has no direction (px). */
const NEAR = 3;
const ENDS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Alt', 'Meta', 'Control']);

export function createTurning({ surface, presses }: CanvasKit, turned: Turned): Turning {
  const steps = keySteps<number>(() => ({
    input: turned.tell,
    commit: ({ gesture }) => turned.finish(gesture),
    cancel: (_, gesture) => turned.giveBack(gesture),
    label: () => '',
  }));

  const step = (event: KeyboardEvent, by: number): void => {
    // A key still down since Esc or a press ended its steps starts nothing.
    if (event.repeat && !steps.live()) return;
    if (!event.repeat) steps.settle();
    if (steps.live() || turned.begin(() => void steps.cancel())) steps.step(event.key, turned.now(), (turn) => clean(turn + by), event.repeat);
  };

  const cursor = (grip: Grip): Cursor => {
    if (surface.element) drawTurnCursors(surface.element.ownerDocument);
    return cursorOf(grip, turned.now());
  };

  return {
    cursor,
    grab(grip) {
      let from = 0;
      let gone: ReturnType<typeof sweepRound>;
      return {
        cursor: cursor(grip),
        start(spot) {
          // A step of the keys that has come since the press is over, and drawn, first.
          flushSync(steps.leave);
          const held = turned.begin(presses.cancel);
          if (!held) return false;
          from = held.turn;
          gone = sweepRound(held.about, spot.at);
        },
        move(spot, gesture) {
          const turn = turnTo(from, gone(spot.at, NEAR / spot.scale), { step: spot.shift ? turned.step() : null, fine: spot.alt });
          presses.show(cursorOf(grip, turn));
          turned.tell(turn, gesture);
        },
        end: (_, gesture) => turned.finish(gesture),
        cancel: turned.giveBack,
      };
    },
    reset() {
      if (!turned.begin(() => {})) return;
      const gesture = nextGesture('reset');
      turned.tell(0, gesture);
      turned.finish(gesture);
    },
    key(event, plain = false) {
      const { key, code, target, altKey, ctrlKey, metaKey, shiftKey } = event;
      const way = key === 'ArrowUp' || (plain && key === 'ArrowRight') ? 1 : key === 'ArrowDown' || (plain && key === 'ArrowLeft') ? -1 : 0;
      const isHeld = plain ? !altKey && !ctrlKey && !metaKey : matchKeys({ key, code, altKey, ctrlKey, metaKey, shiftKey: false }, `⌥ ⌘ ${key}`, platformOf((target as Element).ownerDocument));
      if (!way || !isHeld) {
        // Any other key is another thing to do; ⇧ alone only changes how far these go.
        if (!['Shift', 'Alt', 'Meta', 'Control'].includes(key)) steps.settle();
        return false;
      }
      event.preventDefault();
      if (!presses.dragging) step(event, way * (shiftKey ? turned.step() : 1));
      return true;
    },
    released(event) {
      if (ENDS.has(event.key)) steps.settle();
    },
    leave: steps.leave,
    cancel: steps.cancel,
  };
}
