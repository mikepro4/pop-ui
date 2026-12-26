'use client';
// TurnHandle: a box turned about a point by pulling just outside one of its corners, for a picture that draws a box of its
// own (inside a SelectionBox it is the `turn` prop). At a desk nothing of it is seen but the cursor over a corner's zone;
// under a finger a knob stands above the box. The angle is under it while it turns. One gesture, one commit of a number
// of degrees that is never brought round to 0.
import { createElement as h, Fragment, useContext, useReducer, useRef, useState, type JSX, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { announce } from './announce.ts';
import { CanvasContext, OverPicture, type CanvasKit } from './canvas-context.ts';
import { DESK_SIZES, gripAt, gripSizes, type Grip } from './canvas-grips.ts';
import { createHand, type HandGiven } from './canvas-hand.ts';
import { isSameBox, type Boxes } from './canvas-held.ts';
import { boxToPixels, clean, middleOf, type Box, type Point } from './canvas-math.ts';
import { useCanvasMessages } from './canvas-messages.ts';
import { ORDER, type Spot, type Taker } from './canvas-press.ts';
import { transformBox, turnOf } from './canvas-transform.ts';
import { useCommitHold } from './commit-hold.ts';
import { densityAt, useTouchScope, type Density } from './density.ts';
import { createLoupe, throughLoupe, type LoupePaint } from './loupe.ts';
import { isComposed } from './match-keys.ts';
import { typedFieldAt } from './menu-host.ts';
import { useBrowserLayoutEffect, warnOnce } from './parts.ts';
import { createMarks } from './selection-marks.ts';
import { onKnob, TurnKnob } from './turn-knob.ts';
import { createTurning } from './turning.ts';
import type { Commit } from './types.ts';

export type TurnHandleProps = {
  /** The box that is turned, in the frame's units, with its turn: a thing's own, or the one round several. */
  box: Box;
  /** What it turns about, in the frame's units. Default the box's middle. */
  pivot?: Point;
  /** The degrees ⇧ keeps to. Default 15. */
  step?: number;
  /** The turn now, in degrees: at most once a frame. */
  onInput(turn: number, gesture: string): void;
  /** Once, at the release. Return false when you do not take it. */
  onCommit(commit: Commit<number>): void;
  /** The gesture is taken back; `back` is the turn it began from, or the one somebody else has given it meanwhile. */
  onCancel?(gesture: string, back: number): void;
  /** Draft, and may still change. While a finger turns it, a small loupe over the finger shows what it covers: paint the
   *  picture into it, in the frame's units (`LoupePaint`). Left out, there is none. */
  loupe?: LoupePaint;
  /** Nothing turns it, and nothing is drawn. */
  disabled?: boolean;
  /** Its name, and what a commit is called. Default "Turn". */
  label?: string;
};

/** What the hand holds: a turn, and no place. Where the box is stays the application's. */
const IT = 'it';
const turnedBy = (turn: number): Box => ({ x: 0, y: 0, w: 0, h: 0, turn });
const turnIn = (boxes: Boxes | undefined): number => boxes?.[IT]?.turn ?? 0;
const sameTurns = (a: Boxes, b: Boxes): boolean => isSameBox(a[IT]!, b[IT]!) && Math.abs(turnIn(a) - turnIn(b)) < 1;
const tenth = (n: number): number => Math.round(n * 10) / 10 + 0;

type Now = HandGiven & { box: Box; turn: number; about: Point; step: number; words: (turn: number) => string; loupe: LoupePaint | undefined };
type Parts = { root: RefObject<HTMLDivElement | null>; readout: RefObject<HTMLDivElement | null> };

function createTurn(kit: CanvasKit, now: () => Now, parts: Parts) {
  const { surface, presses } = kit;
  const mark = createMarks(() => ({ box: parts.root.current, readout: parts.readout.current }));
  let density: Density | null = null;
  let sizes = DESK_SIZES;

  /** The box as it is drawn: as given, and turned about the pivot by what the application has not answered yet. */
  const boxNow = (): Box => {
    const { box, turn, about } = now();
    const by = clean((hand.standing()?.box.turn ?? turn) - (box.turn ?? 0));
    return by ? transformBox(turnOf({ ids: [], box, boxes: {} }, by, about), box) : box;
  };
  const paint = (): void => {
    const at = surface.drawn();
    if (!at) return;
    const box = boxNow();
    mark(at, { box, sizes, words: hand.kind ? now().words(box.turn ?? 0) : '', knob: density === 'touch' });
  };
  const hand = createHand(now, paint);
  let from = 0;
  const turning = createTurning(kit, {
    begin(stop) {
      const held = hand.begin('turn', [IT], stop);
      return held && { turn: (from = held.box.turn ?? 0), about: now().about };
    },
    tell(turn, gesture) {
      const { held } = hand;
      if (!held) return;
      const transform = turnOf(held, turn - from);
      hand.tell(transform, transformBox(transform, held.box), gesture);
    },
    finish: hand.finish,
    giveBack: hand.giveBack,
    now: () => boxNow().turn ?? 0,
    step: () => now().step,
  });

  const loupe = createLoupe(() => parts.root.current, () => now().loupe);
  const gripOf = (spot: Spot): Grip | null => {
    const at = surface.drawn();
    return at && gripAt(spot.px, boxToPixels(boxNow(), at.place), { sizes, handles: [], turns: density === 'touch' ? 'knob' : 'zones', finger: spot.touch });
  };
  const key = (event: KeyboardEvent): void => {
    const target = event.target as Element;
    // The knob answers for itself.
    if (event.defaultPrevented || isComposed(event) || typedFieldAt(target) || target.closest('.pu-turn')) return;
    if (event.key === 'Escape' ? !turning.cancel() : !turning.key(event)) return;
    event.preventDefault();
    event.stopPropagation();
  };

  const zones: Taker = {
    order: ORDER.zones,
    over(spot) {
      const grip = spot && gripOf(spot);
      return grip ? turning.cursor(grip) : undefined;
    },
    press(spot) {
      // Drawn before it is asked where its corners are.
      flushSync(turning.leave);
      const grip = gripOf(spot);
      return grip && turning.grab(grip);
    },
    double(spot) {
      const grip = gripOf(spot);
      if (grip) turning.reset();
      return grip !== null;
    },
  };

  return {
    turning,
    drawn(): void {
      const root = parts.root.current;
      if (!root) return;
      const next = densityAt(root);
      if (next !== density) {
        const style = root.ownerDocument.defaultView?.getComputedStyle(root);
        [density, sizes] = [next, gripSizes(next === 'touch', (token) => style?.getPropertyValue(token) ?? '')];
      }
      hand.drawn();
      paint();
      presses.again();
    },
    attach(): () => void {
      const area = surface.element;
      const off = [
        surface.follow(paint),
        presses.take(throughLoupe(zones, loupe, surface)),
      ];
      const heard: [string, (event: never) => void][] = [
        ['keydown', key],
        ['keyup', turning.released],
        ['focusout', turning.leave],
      ];
      for (const [type, listener] of heard) area?.addEventListener(type, listener as EventListener);
      return () => {
        turning.cancel();
        for (const one of off) one();
        for (const [type, listener] of heard) area?.removeEventListener(type, listener as EventListener);
      };
    },
  };
}

function Turn(props: TurnHandleProps & { kit: CanvasKit }): JSX.Element {
  const { kit, box, pivot, step = 15 } = props;
  const words = useCanvasMessages();
  const name = props.label ?? words.turn;
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const parts: Parts = { root: useRef(null), readout: useRef(null) };
  const touch = useTouchScope(() => parts.root.current);
  const latest = useRef<Now>(null!);
  const [own] = useState(() => createTurn(kit, () => latest.current, parts));
  const hold = useCommitHold<Boxes>(() => parts.root.current?.ownerDocument.defaultView, sameTurns);
  const given = { [IT]: turnedBy(box.turn ?? 0) };
  const boxes = hold.read(given);
  const turn = turnIn(boxes);

  const now: Now = {
    hit: { at: () => null, within: () => [], boxOf: (id) => (id === IT ? given[IT]! : null) },
    boxes,
    hold,
    chosen: [IT],
    box,
    turn,
    about: pivot ?? middleOf(box),
    step,
    words: (at) => words.angle(tenth(at)),
    loupe: props.loupe,
    label: () => name,
    onInput: (transform, gesture) => props.onInput(turnIn(transform.boxes), gesture),
    onCommit: ({ value, from, gesture, label }) => props.onCommit({ value: turnIn(value.boxes), from: turnIn(from.boxes), gesture, label }),
    // Somebody else's by now, it is left as they have it.
    onCancel: (gesture, back) => props.onCancel?.(gesture, turnIn(back.boxes?.[IT] ? back.boxes : given)),
    say: (_, __, at) => {
      if (!onKnob(parts.root.current)) announce(words.turnedTo(tenth(turnIn(at))), parts.root.current?.ownerDocument);
    },
    redraw,
  };
  useBrowserLayoutEffect(() => {
    latest.current = now;
  });
  useBrowserLayoutEffect(() => own.attach(), [own]);
  useBrowserLayoutEffect(() => own.drawn());

  return h(
    Fragment,
    null,
    h('div', { ref: parts.root, className: 'pu-turn' }, touch ? h(TurnKnob, { turn: tenth(turn), label: name, words, turning: own.turning }) : null),
    h('div', { ref: parts.readout, className: 'pu-selection__readout', 'aria-hidden': true, hidden: true }),
  );
}

/** Turns a box of your own, inside its `CanvasView`. */
export function TurnHandle(props: TurnHandleProps): JSX.Element {
  const kit = useContext(CanvasContext);
  try {
    if (process.env.NODE_ENV !== 'production' && !kit) warnOnce('TurnHandle stands on a picture: draw it inside a CanvasView.');
  } catch {
    // A page with no bundler has no process: nobody is developing there.
  }
  return h(Fragment, null, kit && !props.disabled ? h(OverPicture, null, h(Turn, { ...props, kit })) : null);
}
