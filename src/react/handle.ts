'use client';
// A handle on a picture: one of six looks (point, shape, ring, knob, bar, path) over one pattern. Small to see and
// --pu-handle-hit to hit (20 px at a desk, 44 under a finger), a dark and a light ring so it reads on any picture,
// named with its value, a slider of two values for assistive technology, moved by the arrows as exactly as by the
// pointer. It owns its drag: a press (choose here), inputs at most once a frame in shares of the picture (the frame's
// view and the scale it is drawn at divided out), one commit on release, and a cancel on Esc, a lost pointer or a
// second finger. It never renders React while it is dragged: its parent decides where it goes.
//
// The drag is measured through the scale the frame is drawn at (a zoomed page, a scaled panel, a transformed figure),
// not through a rotation: a handle inside a turned ancestor is not supported, and drifts by the turn.
import { createElement as h, Fragment, useContext, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type Ref } from 'react';
import { useCommitHold } from './commit-hold.ts';
import { isDeleteKey } from './delete-key.ts';
import { FrameContext, geometryOf, FIT, type FrameGeometry, type Mods } from './frame-view.ts';
import { nextGesture } from './gesture.ts';
import { escapedKey } from './key-steps.ts';
import { useLoupe, type LoupePaint } from './loupe.ts';
import type { MenuEntry } from './menu.ts';
import { neverTheBrowsers } from './menu-host.ts';
import { useMessages } from './messages-provider.ts';
import { usePictureMessages } from './picture-messages.ts';
import { joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { Tooltip } from './tooltip.ts';
import type { Commit } from './types.ts';
import { useLongPress } from './use-long-press.ts';
import { keepTyped } from './typing.ts';
import { usePointerDrag, useLatest, type DragAt } from './use-pointer-drag.ts';
import { isMenuKey, menuNamed, partMenu, placeAt, useMenuPlace } from './value.ts';

export type HandleKind = 'point' | 'shape' | 'ring' | 'knob' | 'bar' | 'path';
/** A corner of a handle's mark, where its tag stands. */
export type TagCorner = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';

type Place = { x: number; y: number };

export type HandleProps = {
  kind: HandleKind;
  /** Its place in shares of the picture; may lie outside 0 to 1 (drawn at the edge as a ring). */
  x: number;
  y: number;
  /** Its name: "Light 2", "Length". */
  label: string;
  /** Its value, spoken and shown on rest: "across 0.41, down 0.62". */
  value?: string;
  /** The words Undo shows for its drag. Default the label. */
  action?: string;
  selected?: boolean;
  /** Its fill (a point: the colour of what it places). */
  colour?: string;
  /** A short mark drawn small beside it (a light's number, as its list says it): seen only, for its name says it. */
  tag?: string;
  /** The corner of the mark its tag stands at. Default the upper right. */
  tagAt?: TagCorner;
  /** A bar's axis, or a point held to one axis. Default both (a bar: x). */
  axis?: 'x' | 'y' | 'both';
  /** A knob's stalk starts here, in shares of the picture. */
  stalk?: { x: number; y: number };
  /** An arrow's step, in shares. Default 0.01 (⇧ ten times, ⌥ a tenth). */
  step?: number;
  /** The number its value says first and the range it moves in (a light's across, in the arrangement's units), for
   *  assistive technology. Default the place across in shares of the picture, from 0 to 1. */
  range?: { now: number; min: number; max: number };
  /** The press, before any drag: choose here (⇧ adds). */
  onPress?(mods: Mods): void;
  onInput(at: { x: number; y: number }, mods: Mods, gesture: string): void;
  /** One gesture's end; see `ValueEvents.onCommit` (return `false` when you do not apply it). */
  onCommit(c: Commit<{ x: number; y: number }>): void;
  onCancel?(from: { x: number; y: number }, gesture: string): void;
  /** A path's point: ⌫ removes it. */
  onRemove?(): void;
  /** Its menu: lines, or a function that builds them as the menu opens (so they read what is true then). */
  menu?: readonly MenuEntry[] | false | (() => readonly MenuEntry[]);
  /** Draft, and may still change. While a finger drags it, a small loupe over the finger shows the place it has reached:
   *  paint the picture into it, in shares of the picture (`LoupePaint`). Left out, there is none. */
  loupe?: LoupePaint;
  disabled?: boolean | string;
  ref?: Ref<HTMLButtonElement>;
};

/** How long a long press shows the name and value over a handle that has no menu. */
const NAME_MS = 1400;

const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;
const modsOf = (e: { shiftKey: boolean; altKey: boolean; metaKey: boolean; ctrlKey?: boolean }): Mods => ({ shift: e.shiftKey, alt: e.altKey, meta: e.metaKey });
const ARROWS: Readonly<Record<string, [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/**
 * Puts a handle's button (and a knob's stalk) where its place falls through the frame's view, by style, outside
 * React: what a handle does after each render, and what a control that moves its handles during a drag calls itself.
 * A place outside what is shown is drawn at the picture's edge, as a ring (data-edge). Says whether it is at the edge.
 */
export function placeHandle(button: HTMLElement, at: Place, geometry: FrameGeometry, stalk?: { element: HTMLElement | null; from: Place } | null): boolean {
  const { view } = geometry;
  const sx = (at.x - view.x) * view.zoom + 0.5;
  const sy = (at.y - view.y) * view.zoom + 0.5;
  const edge = !(sx >= 0 && sx <= 1 && sy >= 0 && sy <= 1);
  const cx = Math.min(1, Math.max(0, sx));
  const cy = Math.min(1, Math.max(0, sy));
  button.style.left = `${round6(cx * 100)}%`;
  button.style.top = `${round6(cy * 100)}%`;
  if (edge) button.setAttribute('data-edge', '');
  else button.removeAttribute('data-edge');
  button.setAttribute('data-placed', '');
  const line = stalk?.element;
  if (line && stalk) {
    const W = geometry.width;
    const H = geometry.height;
    const from = geometry.toPixels(stalk.from);
    const x0 = cx * W;
    const y0 = cy * H;
    const dx = from.x - x0;
    const dy = from.y - y0;
    // Drawn only as far as the picture shows, and not at all from a knob drawn at the edge as a ring.
    let reach = 1;
    if (dx > 0) reach = Math.min(reach, (W - x0) / dx);
    if (dx < 0) reach = Math.min(reach, -x0 / dx);
    if (dy > 0) reach = Math.min(reach, (H - y0) / dy);
    if (dy < 0) reach = Math.min(reach, -y0 / dy);
    const length = W > 0 && !edge ? Math.hypot(dx, dy) * Math.max(0, reach) : 0;
    line.style.width = `${round6(length)}px`;
    line.style.rotate = `${round6((Math.atan2(dy, dx) * 180) / Math.PI)}deg`;
  }
  return edge;
}

/** One handle. Placed by the Frame it stands in, from shares of the picture. */
export function Handle(props: HandleProps): JSX.Element | null {
  const { kind, label, value, selected, colour, disabled = false, menu } = props;
  const messages = useMessages();
  const words = usePictureMessages();
  const geometry = useContext(FrameContext) ?? geometryOf(FIT, 0, 0);
  const latest = useLatest({ props, geometry });
  const button = useRef<HTMLButtonElement | null>(null);
  // Drawn, and begun from: the place given, or a commit of the handle's the application has not applied yet.
  const kept = useCommitHold<Place>(() => button.current?.ownerDocument.defaultView);
  const place = kept.read({ x: props.x, y: props.y });
  const placeNow = (): Place => kept.read({ x: latest.current.props.x, y: latest.current.props.y });
  const stalkEl = useRef<HTMLSpanElement | null>(null);
  const off = disabled !== false;
  const reason = typeof disabled === 'string' ? disabled : undefined;
  // Set at a drag's start and end only, so the tooltip keeps away while it goes on: never a render per move.
  const [busy, setBusy] = useState(false);
  const [named, setNamed] = useState(false);
  const menuAt = useMenuPlace();
  // The lines of its menu, made each time it is asked for.
  const made = useRef<readonly MenuEntry[]>([]);
  /** Whether it has a menu now. A menu with no lines is none, and what is asked of it is for what is round the handle. */
  const asked = (): boolean => (made.current = typeof menu === 'function' ? menu() : menu || []).length > 0;

  // Where the drag began (its true place) and the place it has reached.
  const grip = useRef<{ from: Place; back: () => Place; at: Place; chosen: boolean | undefined } | null>(null);
  const keyed = useRef<{ from: Place; back: () => Place; at: Place; gesture: string; mods: Mods } | null>(null);
  // Arrows still down when Esc took their move back: their repeats start nothing until a key is freshly pressed.
  const [escaped] = useState(escapedKey);

  const loupe = useLoupe(button, props.loupe);
  /** Where the finger is on the page. */
  const finger = useRef<Place>({ x: 0, y: 0 });
  const heed = (event: ReactPointerEvent<HTMLElement>): void => void (finger.current = { x: event.clientX, y: event.clientY });

  const axis = props.axis ?? (kind === 'bar' ? 'x' : 'both');

  const drag = usePointerDrag<HTMLButtonElement>({
    disabled: off || geometry.disabled,
    onPress: (at) => {
      // What is typed is kept first: the press takes hold of the handle where that leaves it, and chooses it after.
      keepTyped(button.current);
      const p = latest.current.props;
      // A held arrow ends as its own commit before a press begins, and the drag goes on from where the keys left it
      // (the place given may not show that commit yet).
      const k = keyed.current;
      endKeys();
      const from = k ? k.at : placeNow();
      // Whether it was chosen before this press: a press chooses it, but under a finger only a tap before moves it.
      grip.current = { from, back: kept.start(from), at: from, chosen: p.selected };
      p.onPress?.(modsOf(at));
    },
    onStart: (at) => {
      // A tap chooses before a drag moves: under a finger, a handle not yet chosen does not move.
      if (at.pointerType === 'touch' && grip.current?.chosen === false) return false;
      // Two fingers on the picture are the view's: a finger that lands second never starts a drag of its own.
      if (latest.current.geometry.twoFingers()) return false;
      setBusy(true);
      return true;
    },
    onMove: (at: DragAt) => {
      const g = grip.current;
      if (!g) return;
      const { geometry: geo, props: p } = latest.current;
      const zoom = geo.view.zoom || 1;
      const ax = p.axis ?? (p.kind === 'bar' ? 'x' : 'both');
      const dx = ax === 'y' || geo.width <= 0 ? 0 : at.dx / (geo.width * zoom);
      const dy = ax === 'x' || geo.height <= 0 ? 0 : at.dy / (geo.height * zoom);
      g.at = { x: round6(g.from.x + dx), y: round6(g.from.y + dy) };
      p.onInput(g.at, modsOf(at), at.gesture);
      const el = button.current;
      if (!p.loupe || !el || at.pointerType !== 'touch' || grip.current !== g) return;
      // The page may be drawn at another scale than it is laid out.
      const drawn = zoom * (el.offsetWidth > 0 ? el.getBoundingClientRect().width / el.offsetWidth || 1 : 1);
      loupe.show(finger.current, g.at, { x: geo.width * drawn, y: geo.height * drawn });
    },
    onEnd: (at, moved) => {
      loupe.hide();
      const g = grip.current;
      grip.current = null;
      if (!moved || !g) return;
      setBusy(false);
      const p = latest.current.props;
      // A drag that came back where it began is told as a cancel: one commit or one cancel a gesture.
      if (g.at.x === g.from.x && g.at.y === g.from.y) {
        p.onCancel?.(g.back(), at.gesture);
        return;
      }
      kept.keep({ value: g.at, from: g.from });
      kept.answer(p.onCommit({ value: g.at, from: g.from, gesture: at.gesture, label: p.action ?? p.label }));
    },
    onCancel: (gesture) => {
      loupe.hide();
      const g = grip.current;
      grip.current = null;
      setBusy(false);
      if (g) latest.current.props.onCancel?.(g.back(), gesture);
    },
  });

  const hold = useLongPress(
    (at) => {
      drag.cancel();
      const mouse = at.pointerType === 'mouse';
      if (mouse || asked()) menuAt.open({ x: at.x, y: at.y, how: mouse ? 'pointer' : 'hold' });
      else setNamed(true);
    },
    // One that is off says its name under no finger, but its menu opens as by the keys.
    { accept: () => !off || asked() },
  );

  useBrowserLayoutEffect(() => {
    if (!named) return;
    const timer = setTimeout(() => setNamed(false), NAME_MS);
    return () => clearTimeout(timer);
  }, [named]);

  // Placed after every render, by the same function a control calls while it moves the handle itself.
  useBrowserLayoutEffect(() => {
    if (button.current) placeHandle(button.current, place, geometry, props.stalk ? { element: stalkEl.current, from: props.stalk } : null);
  });

  const endKeys = (): void => {
    const k = keyed.current;
    keyed.current = null;
    if (!k) return;
    const p = latest.current.props;
    // Keys that came back where they began are told as a cancel: one commit or one cancel a gesture.
    if (k.at.x === k.from.x && k.at.y === k.from.y) {
      p.onCancel?.(k.back(), k.gesture);
      return;
    }
    kept.keep({ value: k.at, from: k.from });
    kept.answer(p.onCommit({ value: k.at, from: k.from, gesture: k.gesture, label: p.action ?? p.label }));
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>): void => {
    if (isMenuKey(event)) {
      if (!asked()) return;
      event.preventDefault();
      menuAt.open(placeAt(event.currentTarget));
      return;
    }
    if (event.key === 'Escape' && keyed.current) {
      // Esc during a held arrow: the handle returns where the keys began, nothing is committed, and the key's release
      // does nothing.
      event.preventDefault();
      event.stopPropagation();
      const k = keyed.current;
      keyed.current = null;
      escaped.escaped();
      props.onCancel?.(k.back(), k.gesture);
      return;
    }
    if (off) return;
    if (isDeleteKey(event) && kind === 'path' && props.onRemove) {
      event.preventDefault();
      props.onRemove();
      return;
    }
    const dir = ARROWS[event.key];
    if (!dir || event.metaKey || event.ctrlKey) return;
    if ((axis === 'x' && dir[0] === 0) || (axis === 'y' && dir[1] === 0)) return;
    event.preventDefault();
    if (escaped.ignores(event)) return;
    const step = (props.step ?? 0.01) * (event.shiftKey ? 10 : event.altKey ? 0.1 : 1);
    const k = (keyed.current ??= { from: place, back: kept.start(place), at: place, gesture: nextGesture('key'), mods: modsOf(event) });
    k.at = { x: round6(k.at.x + dir[0] * step), y: round6(k.at.y + dir[1] * step) };
    k.mods = modsOf(event);
    props.onInput(k.at, k.mods, k.gesture);
  };

  if (geometry.disabled) return null;

  const said = value ? `${label}, ${value}` : label;
  const mark = h('span', {
    className: 'pu-handle__mark',
    style: colour ? ({ '--pu-handle-colour': colour } as Record<string, string>) : undefined,
  });
  const stalk = kind === 'knob' && props.stalk ? h('span', { className: 'pu-handle__stalk', ref: stalkEl, 'aria-hidden': true }) : null;
  const tag = props.tag ? h('span', { className: 'pu-handle__tag', 'data-at': props.tagAt ?? 'top-right', 'aria-hidden': true }, props.tag) : null;
  const target = h(
    'button',
    {
      ref: joinRefs<HTMLButtonElement | null>(button, drag.ref, props.ref),
      type: 'button',
      tabIndex: 0,
      className: 'pu-handle',
      role: 'slider',
      'aria-roledescription': words.handle,
      'aria-label': said,
      'aria-valuenow': round6(props.range?.now ?? (axis === 'y' ? place.y : place.x)),
      'aria-valuemin': round6(props.range?.min ?? Math.min(0, axis === 'y' ? place.y : place.x)),
      'aria-valuemax': round6(props.range?.max ?? Math.max(1, axis === 'y' ? place.y : place.x)),
      'aria-valuetext': value ?? words.place(place.x, place.y),
      'aria-orientation': axis === 'y' ? 'vertical' : 'horizontal',
      'aria-disabled': off || undefined,
      'aria-description': selected ? words.chosen : undefined,
      'data-kind': kind,
      'data-body': kind === 'point' && colour ? '' : undefined,
      'data-chosen': selected || undefined,
      'data-disabled': off || undefined,
      'data-axis': kind === 'bar' || axis !== 'both' ? axis : undefined,
      'data-pu-cursor': kind === 'bar' ? (axis === 'y' ? 'resize-ns' : 'resize-ew') : undefined,
      onKeyDown,
      onKeyUp: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
        if (ARROWS[event.key]) endKeys();
      },
      onBlur: endKeys,
      onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
        heed(event);
        hold.handlers.onPointerDown(event);
      },
      onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
        heed(event);
        hold.handlers.onPointerMove(event);
      },
      onPointerUp: hold.handlers.onPointerUp,
      onPointerCancel: hold.handlers.onPointerCancel,
      onPointerLeave: hold.handlers.onPointerLeave,
      onContextMenu: (event: Parameters<typeof hold.handlers.onContextMenu>[0]) => {
        // The browser's menu never shows over a handle; with no menu of its own, the picture's answers, or what is round it.
        if (!asked()) return neverTheBrowsers(event, true);
        event.stopPropagation();
        hold.handlers.onContextMenu(event);
      },
    },
    stalk,
    mark,
    tag,
  );
  const tip = h(Tooltip, {
    label: reason ?? label,
    ...(value && !reason ? { more: value } : {}),
    kind: 'label',
    disabled: busy || menuAt.place !== null,
    ...(named ? { open: true } : {}),
    children: target,
  });
  const opened = menuAt.place && made.current.length ? partMenu(made.current, menuAt.place, menuNamed(messages, label), button.current, menuAt.close) : null;
  return h(Fragment, null, tip, opened);
}
