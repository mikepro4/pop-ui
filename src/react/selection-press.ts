// What presses do on a picture whose things can be chosen: on the handles and the turning zones of what is chosen, then on
// the things. The table of the press is press-rules.ts, where a handle ends is canvas-grips.ts, what a gesture does to
// the things is canvas-transform.ts, and what becomes of it canvas-hand.ts: here they meet.
import { flushSync } from 'react-dom';
import { cursorOf, gripAt, isSmall, TOUCH_SIZES, type Grip, type GripSizes } from './canvas-grips.ts';
import type { Hand, HandGiven } from './canvas-hand.ts';
import { sameIds } from './canvas-held.ts';
import { boxToPixels, clean, distanceTo, intoBox, type Box, type Point } from './canvas-math.ts';
import { ORDER, type Grab, type Presses, type Spot, type Taker } from './canvas-press.ts';
import { snapMove, snapSize, type Snapper } from './canvas-snap.ts';
import type { Surface } from './canvas-surface.ts';
import { moveOf, pulledBox, resizeOf, type HandleAt } from './canvas-transform.ts';
import type { MenuPlace } from './part-menu.ts';
import { areKin, pressedThing, pressRule, thingUnder, type Choice, type PressRule } from './press-rules.ts';
import type { Turning } from './turning.ts';

export type SelectionGiven = HandGiven & {
  /** What is chosen, as it is drawn; and those of it that can be changed. */
  ids: readonly string[];
  free: readonly string[];
  handles: readonly HandleAt[];
  turns: 'zones' | 'knob' | null;
  /** Whether a corner keeps the proportion with no key held. */
  inShape: boolean;
  /** The least a side becomes. */
  least: number;
  snapper: Snapper | null;
  onOpen?: ((id: string, at: Point | null) => void) | undefined;
  /** Opens the menu of what is chosen; false where it has none. */
  menu(place: MenuPlace): boolean;
};

export type SelectionParts = {
  surface: Surface;
  presses: Presses;
  hand: Hand;
  turning: Turning;
  read(): SelectionGiven;
  sizes(): GripSizes;
  /** The box as it is drawn now, in the frame's units: null with nothing that can be changed. */
  box(): Box | null;
  /** Tells the application of another selection; false where it does not take it. */
  choose(choice: Choice): boolean;
  /** Those told of late: the application may still be on its way to one of them. */
  mine(): readonly (readonly string[])[];
  /** The handle under the pointer, and the one pressed that has not been pulled yet. */
  mark(what: 'over' | 'pressed', at: HandleAt | null): void;
  /** What the keys have in hand is over: a press is another gesture. */
  leaveKeys(): void;
};

export function selectionTakers({ surface, presses, hand, turning, read, sizes, box, choose, mine, mark, leaveKeys }: SelectionParts): readonly Taker[] {
  /** The box in the area's own pixels. */
  const drawnBox = (): Box | null => {
    const [now, at] = [surface.drawn(), box()];
    return now && at && boxToPixels(at, now.place);
  };
  const gripOf = (spot: Spot): Grip | null => {
    const px = drawnBox();
    const { handles, turns } = read();
    return px && gripAt(spot.px, px, { sizes: sizes(), handles, turns, finger: spot.touch });
  };

  // ------------------------------------------------------------------------------------------------ the handles

  const resize = ({ at }: Grip, cursor: NonNullable<Grab['cursor']>): Grab => {
    let from: Point;
    return {
      cursor,
      start(spot) {
        from = spot.at;
        mark('pressed', null);
        flushSync(leaveKeys);
        return hand.begin('resize', read().free, presses.cancel) !== null;
      },
      move(spot, gesture) {
        const { held } = hand;
        if (!held) return;
        const { least, snapper, inShape } = read();
        const how = { fromMiddle: spot.alt, inShape: inShape !== spot.shift, least };
        const pulled = pulledBox(held.box, at, { x: spot.at.x - from.x, y: spot.at.y - from.y }, how);
        const to = snapper ? snapSize(snapper, held, pulled, at, how, spot.control) : pulled;
        hand.tell(resizeOf(held, to, at, how.fromMiddle), to, gesture);
      },
      end: (_, gesture) => hand.finish(gesture),
      cancel: hand.giveBack,
      done() {
        mark('pressed', null);
        read().snapper?.clear();
      },
    };
  };
  /** A finger's targets, and the places outside the corners, are wider than what is seen of them: the thing beside the
   *  box that one of them lies over. */
  const beside = (spot: Spot): string | null => {
    const { hit, ids } = read();
    const id = spot.touch || gripOf(spot)?.kind === 'zone' ? pressedThing(hit, spot, ids) : null;
    return id !== null && !ids.includes(id) ? id : null;
  };
  const handles: Taker = {
    order: ORDER.handles,
    over(spot) {
      const grip = spot && gripOf(spot);
      mark('over', grip?.kind === 'handle' ? grip.at : null);
      if (!grip) return undefined;
      return grip.kind === 'handle' ? cursorOf(grip, box()!.turn) : turning.cursor(grip);
    },
    press(spot) {
      const grip = gripOf(spot);
      if (!grip) return null;
      flushSync(leaveKeys);
      if (grip.kind === 'handle') mark('pressed', grip.at);
      const grab = grip.kind === 'handle' ? resize(grip, cursorOf(grip, box()!.turn)) : turning.grab(grip);
      return {
        ...grab,
        tap() {
          const id = beside(spot);
          if (id !== null) choose({ ids: [id], how: 'replace' });
        },
      };
    },
    double(spot) {
      const grip = gripOf(spot);
      if (!grip || (grip.kind === 'handle' && spot.touch)) return false;
      if (grip.kind !== 'handle') turning.reset();
      return true;
    },
    // What is taken hold of by it is what is chosen: its menu, though the place may be a little out of it.
    menu: (spot, place) => gripOf(spot) !== null && beside(spot) === null && read().menu(place),
  };

  // ------------------------------------------------------------------------------------------------ the things

  /** What ⌘ chose last, and where: pressed there again, it reaches the one under it. */
  let deep: { id: string; at: Point } | null = null;

  /** The one thing chosen, where it is too small on the screen to be found for certain: the room its handles leave free is
   *  its own, whatever lies there. */
  const smallAt = (spot: Spot): string | null => {
    const { free } = read();
    const px = free.length === 1 && !spot.command ? drawnBox() : null;
    if (!px || !isSmall(px, sizes())) return null;
    const room = (spot.touch ? TOUCH_SIZES : sizes()).free;
    const at = intoBox(spot.px, px);
    return Math.abs(at.x) <= Math.max(px.w, room) / 2 && Math.abs(at.y) <= Math.max(px.h, room) / 2 ? free[0]! : null;
  };

  const things: Taker = {
    order: ORDER.things,
    press(spot) {
      // Drawn before anything is asked: the things are where the keys have left them.
      flushSync(leaveKeys);
      const { hit, ids } = read();
      // The one ⌘ chose there last, while it still lies there: it may have been dragged away since.
      const isAgain = spot.command && deep !== null && ids.includes(deep.id) && Math.hypot(deep.at.x - spot.at.x, deep.at.y - spot.at.y) <= spot.slack;
      const again = isAgain && hit.under?.(spot.at, spot.slack).includes(deep!.id) ? deep!.id : null;
      const id = again ?? smallAt(spot) ?? pressedThing(hit, spot, ids);
      const under = again === null ? null : thingUnder(hit, spot, again);
      const round = box();
      const inside = round !== null && distanceTo(spot.at, round) === 0;
      deep = spot.command && id !== null ? { id, at: spot.at } : null;
      /** What the press does, by what is chosen now. */
      const ruled = (): PressRule => {
        const { hit: now, ids: selected } = read();
        const kin = id === null || selected.includes(id) ? [] : selected.filter((one) => areKin(now, id, one));
        return pressRule({ id, under, selected, kin, inside, shift: spot.shift, touch: spot.touch });
      };
      let rule = ruled();
      let chosen: readonly string[] = [];
      let taken = true;
      const begin = (): void => {
        ({ chosen } = read());
        rule = ruled();
        taken = rule.press === null || choose(rule.press);
      };
      const tap = (): void => {
        if (!rule.tap) return;
        if (under !== null) deep = { id: under, at: spot.at };
        choose(rule.tap);
      };
      // The ground is left to whoever draws an area on it.
      if (!rule.drag && id === null) return { begin, tap };
      return {
        begin,
        tap,
        cursor: 'carry',
        start:
          rule.drag &&
          (() => {
            // An arrow may have come since the press: its step is over, and drawn, before the hand takes hold.
            flushSync(leaveKeys);
            // What the press chose, unless the application has made something else of it.
            const { chosen: now } = read();
            return taken && hand.begin('move', sameIds(now, chosen) ? (rule.drag ?? []) : now, presses.cancel, mine()) !== null;
          }),
        move(at, gesture) {
          const { held } = hand;
          if (!held) return;
          const [dx, dy] = [at.at.x - spot.at.x, at.at.y - spot.at.y];
          const across = Math.abs(dx) >= Math.abs(dy);
          const axes = { x: !at.shift || across, y: !at.shift || !across };
          let by = { x: axes.x ? Math.round(dx) : 0, y: axes.y ? Math.round(dy) : 0 };
          const { snapper } = read();
          if (snapper) by = snapMove(snapper, held, by, axes, at.control);
          hand.tell(moveOf(held, by.x, by.y), { ...held.box, x: clean(held.box.x + by.x), y: clean(held.box.y + by.y) }, gesture);
        },
        end: (_, gesture) => hand.finish(gesture),
        cancel: hand.giveBack,
        done: () => read().snapper?.clear(),
      };
    },
    double(spot) {
      const { hit, ids, onOpen } = read();
      const id = smallAt(spot) ?? pressedThing(hit, spot, ids);
      if (id === null) return false;
      if (ids.includes(id)) onOpen?.(id, spot.at);
      return true;
    },
    menu(spot, place) {
      const { hit, ids, menu } = read();
      const id = smallAt(spot) ?? pressedThing(hit, spot, ids);
      if (id === null) return false;
      // Drawn before the menu asks what it is for.
      if (!ids.includes(id)) flushSync(() => void choose({ ids: [id], how: 'replace' }));
      return menu(place);
    },
  };
  return [handles, things];
}
