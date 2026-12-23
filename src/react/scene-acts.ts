'use client';
// The acts of a film: a bracket over each act's scenes, as wide as they are, its name and what it holds written only
// where they fit whole; and under a finger, where a bracket would be too small to press, a row of chips. Pressed, an
// act fills the view. A toolbar: one tab stop, the arrows walk it, and an act that leaves with the keyboard on it gives
// it to the one in its place.
//
// Whether a word fits is the layout's to say, never a count of its letters: the words stand in a row one line high that
// wraps, so one that does not fit whole goes to a second line, which is not seen.
import { createElement as h, useRef, useState, useSyncExternalStore, type CSSProperties, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from 'react';
import { pressKeys } from './button.ts';
import { aboutWords } from './film-words.ts';
import { focusIsIn, inItsPlace } from './focus.ts';
import { isMenuKey, placeAt, placeOf, type MenuPlace } from './part-menu.ts';
import { ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { inPlaceOf } from './scene-order.ts';
import type { ActRun, ScenePlaces } from './scene-places.ts';
import { runAt, type FilmStage } from './scene-stage.ts';
import type { ScenesMessages } from './scenes-messages.ts';
import { useLongPress } from './use-long-press.ts';

export type SceneActsProps = {
  stage: FilmStage;
  places: ScenePlaces;
  runs: readonly ActRun[];
  /** How long each lasts, in the order of `runs`. */
  lengths: readonly number[];
  /** The scene that is open, by its place in the film: its act is drawn so. Of chips, the one that holds the playhead. */
  open: number;
  form: 'brackets' | 'chips';
  /** Under a finger: chips are seen, and follow the playhead. */
  touch: boolean;
  words: ScenesMessages;
  second: string;
  language: string;
  onPress(run: ActRun): void;
  /** A right click on an act, a finger held on it, or ⇧ F10. */
  onMenu(run: ActRun, place: MenuPlace, from: HTMLElement): void;
  /** Who takes the keyboard when the last act leaves with it. */
  strip: RefObject<HTMLElement | null>;
};

const nothingMoves = () => () => {};

export function SceneActs(props: SceneActsProps): JSX.Element {
  const { stage, places, runs, lengths, open, form, words } = props;
  const root = useRef<HTMLDivElement | null>(null);
  const [stop, setStop] = useState<string | null>(null);
  const ids = runs.map((run) => run.act.id);
  const actOf = (i: number): number => runs.findIndex((run) => i >= run.from && i <= run.to);
  // A scrub and a player move the playhead outside React: the row is drawn again only as it goes into another act.
  const follows = form === 'chips' && props.touch;
  const holds = useSyncExternalStore(
    follows ? stage.listenMoment : nothingMoves,
    () => actOf((follows ? stage.moment?.i : undefined) ?? open),
    () => actOf(open),
  );
  const tabbed = stop !== null && ids.includes(stop) ? stop : (ids[Math.max(0, holds)] ?? null);
  /** The act that has the keyboard, or had it as it left, and the order it stood in; `over`: a menu has it for a while. */
  const keyboardOn = useRef<{ id: string; order: readonly string[]; over: boolean } | null>(null);
  const buttonOf = (id: string | undefined): HTMLElement | null => (id === undefined ? null : ([...(root.current?.querySelectorAll<HTMLElement>('[data-pu-act]') ?? [])].find((el) => el.getAttribute('data-pu-act') === id) ?? null));
  const inPlace = (): HTMLElement | null => {
    const was = keyboardOn.current;
    return was && (buttonOf(inPlaceOf(was.order, was.id, (id) => ids.includes(id))) ?? props.strip.current);
  };

  useBrowserLayoutEffect(() => {
    const el = root.current;
    const was = keyboardOn.current;
    if (!el) return;
    // Asked by a menu opened from an act, as it closes and finds that act gone.
    inItsPlace.set(el, inPlace);
    if (!was) return;
    if (ids.includes(was.id)) was.order = ids;
    else if (!was.over && focusIsIn(el.ownerDocument, null)) inPlace()?.focus({ preventScroll: true });
  });
  // The last act has gone, and the toolbar with it: the keyboard that was on it goes to the scenes.
  useBrowserLayoutEffect(() => {
    const el = root.current;
    const { strip } = props;
    return () => {
      if (el?.contains(el.ownerDocument.activeElement)) strip.current?.focus({ preventScroll: true });
    };
  }, [props.strip]);
  // Under a finger the act that holds the playhead is brought into the row, by scrolling the row alone. (In a low
  // timeline the chips share a line with the tools, and that one keeps the tools in view.)
  const held = form === 'chips' ? ids[holds] : undefined;
  useBrowserLayoutEffect(() => {
    const row = root.current;
    const chip = buttonOf(held);
    if (!row || !chip || typeof chip.offsetLeft !== 'number') return;
    const from = chip.offsetLeft - 16;
    const to = chip.offsetLeft + chip.offsetWidth + 16;
    if (from < row.scrollLeft) row.scrollLeft = from;
    else if (to > row.scrollLeft + row.clientWidth) row.scrollLeft = to - row.clientWidth;
  }, [held]);

  const actAt = (target: EventTarget): number => ids.indexOf((target as Element).closest('[data-pu-act]')?.getAttribute('data-pu-act') ?? '');
  const press = useLongPress(
    (where) => {
      const at = actAt(where.target);
      if (at >= 0) props.onMenu(runs[at]!, placeOf(where), buttonOf(ids[at])!);
    },
    { accept: (where) => actAt(where.target) >= 0 },
  );
  const walk = (event: ReactKeyboardEvent<HTMLElement>): void => {
    const at = actAt(event.target);
    if (at >= 0 && isMenuKey(event)) {
      event.preventDefault();
      event.stopPropagation();
      props.onMenu(runs[at]!, placeAt(event.target as Element), event.target as HTMLElement);
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: ids.length - 1 }[event.key];
    if (at < 0 || to === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    const next = buttonOf(ids[Math.min(ids.length - 1, Math.max(0, to))]);
    // A chip is brought into its row by the browser; a bracket's scenes are, below.
    next?.focus({ preventScroll: form === 'brackets' });
    const run = runs[Math.min(ids.length - 1, Math.max(0, to))];
    if (form === 'brackets' && run) stage.reveal(run.from, run.to);
  };

  return h(
    'div',
    {
      ref: root,
      className: form === 'chips' ? 'pu-scenes__chips' : 'pu-scenes__acts',
      role: 'toolbar',
      'aria-label': words.acts,
      ...ownEvents({
        onKeyDown: walk,
        onPointerDown: press.handlers.onPointerDown,
        onPointerMove: press.handlers.onPointerMove,
        onPointerUp: press.handlers.onPointerUp,
        onPointerCancel: press.handlers.onPointerCancel,
        onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
          if (actAt(event.target) >= 0) press.handlers.onContextMenu(event);
        },
        onFocus: (event: { target: EventTarget }) => {
          const id = ids[actAt(event.target)];
          if (id === undefined) return;
          keyboardOn.current = { id, order: ids, over: false };
          setStop(id);
        },
        onBlur: (event: { relatedTarget: EventTarget | null }) => {
          const over = (event.relatedTarget as Element | null)?.closest('[role="menu"], [role="dialog"]');
          if (over && keyboardOn.current) keyboardOn.current.over = true;
          else keyboardOn.current = null;
        },
      }),
      onPointerLeave: press.handlers.onPointerLeave,
    },
    runs.map((run, n) => {
      const { act, from, to } = run;
      const seconds = lengths[n] ?? 0;
      const count = to - from + 1;
      const shared = {
        type: 'button' as const,
        ...pressKeys,
        'data-pu-act': act.id,
        'data-open': n === holds || undefined,
        'aria-label': words.act(act.name, count, seconds),
        'aria-description': act.about,
        tabIndex: act.id === tabbed ? 0 : -1,
        onClick: () => props.onPress(run),
      };
      const inside = [
        h('span', { key: 'name', className: 'pu-scenes__act-name', dir: 'auto' }, act.name),
        h('span', { key: 'holds', className: 'pu-scenes__act-holds' }, words.scenesHold(count, aboutWords(seconds, props.second, props.language))),
      ];
      if (form === 'chips') return h('button', { key: act.id, ...shared, className: 'pu-scenes__chip', 'aria-pressed': n === holds }, inside[0]);
      return h(Bracket, { key: act.id, stage, places, from, to, button: shared }, h('span', { className: 'pu-scenes__act-first' }), inside);
    }),
  );
}

/** An act over its scenes: it moves with them outside React, as they do. */
function Bracket({ stage, places, from, to, button, children }: { stage: FilmStage; places: ScenePlaces; from: number; to: number; button: Record<string, unknown>; children?: ReactNode }): JSX.Element {
  const el = useRef<HTMLButtonElement | null>(null);
  useBrowserLayoutEffect(() => {
    const drawn = el.current;
    if (!drawn) return;
    stage.runs.set(drawn, { from, to });
    return () => void stage.runs.delete(drawn);
  }, [stage, from, to]);
  const { left, width } = runAt(places, from, to, stage.seam);
  return h('button', { ...button, ref: el, className: 'pu-scenes__act', style: { left: `${left}px`, width: `${width}px` } as CSSProperties }, h('span', { className: 'pu-scenes__act-words', 'aria-hidden': true }, children));
}
