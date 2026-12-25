'use client';
// Lights: the control for combined gradients. Soft lights that add up, each a handle on a picture of the frame and a
// row of numbers beside it; the whole arrangement zoomed, shifted and turned on the picture; one commit a gesture,
// recorded by the consumer (the control keeps no history). It draws itself with PlainLights or with the consumer's
// renderer (`picture`).
//
// A gesture is drawn from the control's own copy outside React: one subscription writes the handles and outlines,
// the numbers of the light in hand, the list's amounts and the sequence's ticks by style, and the PlainLights in its
// picture draws from the same copy. A consumer that waits for the commit renders nothing during a drag; one that
// renders on input renders at most once a frame, and then only the parts whose numbers changed render again.
import {
  createElement as h,
  Fragment,
  memo,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { CopyIcon, CurveIcon, DistributeHorizontalIcon, EyeIcon, EyeOffIcon, LockIcon, PlusIcon, SplitIcon, TrashIcon, UnlockIcon } from '../icons/icons.ts';
import { colourOfLight, fieldAt, hexOfColour, lightsToFrame, outlineOf, sequenceStops, type Light, type LightsValue, type Place } from '../lights/field.ts';
import { announce } from './announce.ts';
import { keepPressKeys, pressKeys } from './button.ts';
import { useCommitHold } from './commit-hold.ts';
import { isDeleteKey } from './delete-key.ts';
import { isRtl } from './float.ts';
import { FrameBase } from './frame.ts';
import { FrameContext, type FrameGeometry, type Mods } from './frame-view.ts';
import { nextGesture } from './gesture.ts';
import { Handle, placeHandle, type HandleKind, type TagCorner } from './handle.ts';
import { escapedKey } from './key-steps.ts';
import { IconButton } from './icon-button.ts';
import {
  addLight,
  changeLights,
  deleteLights,
  duplicateLights,
  fromStage,
  LIMITS,
  lightOf,
  mirrorLights,
  moveLights,
  nameOf,
  NEW_LIGHT,
  outlinePoints,
  reorderLight,
  changedPaths,
  sameValue,
  spreadLights,
  stageOf,
  switchLight,
  toStage,
  wholeInLimits,
  putBack,
  shiftSpan,
  valueAt,
  type Stage,
} from './lights-edit.ts';
import { createLive, LiveLightsContext, type LiveStore } from './lights-live.ts';
import { askKeys } from './match-keys.ts';
import type { MenuEntry } from './menu.ts';
import { useMessages } from './messages-provider.ts';
import type { Messages } from './messages.ts';
import { developing, joinRefs, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { useTouchScope } from './density.ts';
import { usePictureMessages, type PictureMessages } from './picture-messages.ts';
import { PlainLights } from './plain-lights.ts';
import { decimalsOf, precisionOf, writeValue } from './sums.ts';
import type { Commit } from './types.ts';
import { useLongPress } from './use-long-press.ts';
import { useLatest, usePointerDrag } from './use-pointer-drag.ts';
import { fillOf, partMenu, placeAt, placeOf, useMenuPlace, Value, type Keyed, type MenuPlace } from './value.ts';
import { ValueRow, type ValueRowProps } from './value-row.ts';

export type { Light, LightsValue } from '../lights/field.ts';
export type { PictureMessages } from './picture-messages.ts';

export type LightsProps = {
  /** The picture's well breathes until your data or renderer is ready; everything that already works keeps working. */
  loading?: boolean;
  /** The value drawn. During a gesture, a value given that changes only what the gesture changes is read as your
   *  answer to it, and the next move goes on from the hand's place (see `onCancel`). */
  value: LightsValue;
  onInput(value: LightsValue, gesture: string): void;
  /**
   * Once, when a gesture ends; see `ValueEvents.onCommit`. By default the picture follows what you give it, at once.
   * Inside `<HoldCommits>`, a commit your store applies late while it gives nothing new is held: the picture and the
   * list draw it, the next gesture begins from it, and the old value given again meanwhile is not a change from
   * outside. Return `false` when you do not apply it.
   */
  onCommit(c: Commit<LightsValue>): void;
  /**
   * A gesture ended with no commit (Esc, a lost pointer, a second finger, an unmount): put back `from`, the value
   * before it. When the value you give changes from outside during a gesture (an undo, a key at the playhead, another
   * person), the gesture is cancelled too, and then `from` is the value you now give with what the gesture itself
   * changed put back as it was before it, so nothing of a cancelled gesture stays without a commit: do not restore an
   * earlier snapshot of your own over it. A cancelled pinch stays so until its fingers lift or its wheel rests.
   *
   * A value is read by its content: a copy of what the control sent, one that writes in a field's default (`on: true`,
   * `bend: 0`), or one that changes only what the gesture changes (rounded, clamped), is your answer and goes on; one
   * that changes anything else (the order of the lights too) is a change from outside, and in development a value like
   * that given right after an input is said once, by its paths. A consumer that rounds must round its commits as it
   * rounds its inputs.
   *
   * A change of yours to the very numbers the gesture is changing (an undo of the light in hand) is told from an
   * answer when it is no copy of anything the control sent and comes when no input waits for its answer (you have
   * answered the last one): the gesture goes on from your value, and its commit's `from` is that value, so with your
   * history it undoes to what you held, and the steps before it stay in reach. A consumer that never answers inputs
   * (it waits for the commit) always has an input waiting: such a change is taken for an answer, the hand holding the
   * light wins, and the commit's `from` is the value before the gesture.
   */
  onCancel?(from: LightsValue, gesture: string): void;
  /** Your renderer; default PlainLights. */
  picture?(value: LightsValue, size: { width: number; height: number }): ReactNode;
  /** The frame's width over its height. Default 16 / 9. */
  ratio?: number;
  /** Most lights. Default 16. */
  max?: number;
  /** Lights the picture does not move (their handles hidden, their numbers still edited). */
  locked?: readonly string[];
  /** The list's lock button; without it no lock button is drawn. */
  onLock?(id: string, locked: boolean): void;
  /** The selected lights' ids. */
  selected?: readonly string[];
  defaultSelected?: readonly string[];
  onSelect?(ids: string[]): void;
  /** An id for a light added or duplicated. Default crypto.randomUUID(). */
  newId?(): string;
  /** Paths like "lights:<id>:rx" ("lights:l7:rx"), "zoom", "turn": a light's by its id, never its place in the list. */
  keyed?(path: string): Keyed;
  onKey?(path: string): void;
  /** The sequence's editor (the draft's Stops); without it the bar only shows. Given the lights' tones as its ticks, Stops
   *  takes the bar's place. */
  renderSequence?(sequence: LightsValue['sequence']): ReactNode;
  /** Your editor for a light's colour (a bare ColourValue fits); without it the swatch only shows. The ground's colour is asked for with the id "ground". */
  renderColour?(id: string, colour: string): ReactNode;
  /** Your own buttons at the end of the tools, after a divider. */
  actions?: ReactNode;
  /** Your own rows under the whole's numbers. */
  extra?: ReactNode;
  label?: string;
  ref?: Ref<HTMLDivElement>;
};

/** Read from the scope's tokens at mount (--pu-handle-knob-away, --pu-handle-near); these when there are none. */
const KNOB_AWAY = 30;
const NEAR = 24;

const sameLists = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const isTyping = (el: EventTarget | null): boolean => el instanceof Element && el.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])') !== null;
const fallbackId = (): string => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return c?.randomUUID ? c.randomUUID() : `light-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
};
const pxOf = (text: string, fallback: number): number => {
  const n = parseFloat(text);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

// ----------------------------------------------------------------------------------------------- the gestures

/** What a handle's drag sets, by the spec's words for it. */
type Grip = 'move' | 'length' | 'width' | 'bend' | 'angle' | 'zoom' | 'turn';

type Session = {
  gesture: string;
  from: LightsValue;
  /** What its cancel hands back (commit-hold.ts): decided as it began. */
  back: () => LightsValue;
  value: LightsValue;
  label: string;
  /** What it changed, said after the label: "Light 2". */
  what: string;
  /** The stage held still while it goes on, so the light stays under the pointer. */
  stage: Stage;
  /** The value last given (at its start, or the consumer's answer to an input since). */
  seen: LightsValue;
  /** Every path its inputs have changed ("lights:l7:x", "zoom"): a value given that changes only these is the
   *  consumer's answer, however it was made (a copy, a rounding); one that changes anything else came from outside. */
  moving: Set<string>;
  /** An input has been sent and no value given since: the next one given is most likely the consumer's answer. */
  answering: boolean;
  /** Every number its inputs have sent, by path: a value given whose changes are all among them is an answer (a
   *  copy, however late it comes), never a change of the consumer's own. */
  sentAt: Map<string, Set<unknown>>;
  /** While a commit before this gesture was held as it began (inside <HoldCommits>): what the application may give and
   *  still be silent (commit-hold.ts); one of these given during the gesture is not a change from outside. */
  behind: readonly LightsValue[];
  /** The gesture this one ended by beginning (it was committed first), as it ended: a value given that is that
   *  commit, applied by the consumer only now, is not a change from outside. */
  ended?: LightsValue | undefined;
};

/** Says once a control, in development, that a value given right after an input changed what the gesture does not
 *  change, so the gesture was taken as interrupted from outside: most often a consumer that hands back something else. */
function tellAnswer(told: { current: boolean }, given: LightsValue, theirs: readonly string[]): void {
  if (told.current || !developing()) return;
  told.current = true;
  const where = (path: string): string => {
    const [, id, field] = path.split(':');
    if (!id) return path === 'lights' ? 'lights (which lights there are, or their order)' : path;
    const at = given.lights.findIndex((l) => l.id === id);
    return `lights[${at < 0 ? id : at}].${field}`;
  };
  console.warn(
    `POP UI Lights: the value came back changed at ${theirs.map(where).join(', ')}; a gesture is cancelled when the value changes outside it. If this is your own answer to onInput, hand back what you were given (a copy, or with only what the gesture changes rounded or clamped).`,
  );
}

/** One handle the picture draws, worked out from a value: where, what it is, and what its drag does. */
type Spot = {
  key: string;
  grip: Grip;
  kind: HandleKind;
  at: Place;
  stalk?: Place;
  label: string;
  text: string;
  light?: string;
  side?: 1 | -1;
  colour?: string;
  /** A body's number, its place in the list: drawn small beside it, so lights of the same colour are told apart. */
  tag?: string;
  tagAt?: TagCorner;
  selected?: boolean;
  range?: { now: number; min: number; max: number };
};

type Drawing = {
  frame: { x: number; y: number; w: number; h: number };
  whole: string | null;
  outlines: { id: string; d: string; chosen: boolean; off: boolean; shadow: boolean }[];
  feather: string | null;
  spots: Spot[];
};

type Scene = {
  value: LightsValue;
  ratio: number;
  stage: Stage;
  chosen: readonly string[];
  locked: readonly string[];
  bend: boolean;
  /** The scope's knob distance and nearest handle, in pixels. */
  away: number;
  near: number;
  geometry: FrameGeometry;
  words: PictureMessages;
};

const n2 = (n: number): string => String(Math.round(n * 100) / 100);
const pathOf = (points: readonly Place[]): string => (points.length ? `M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}Z` : '');

/** How many degrees further from the knob another corner must face before a chosen body's number moves to it. */
const TAG_KEEP = 10;

/** Everything the picture draws over the renderer, in the picture's own pixels and in shares of it; `was`, the corner
 *  the chosen body's number stood at last. */
function drawingOf(s: Scene, was?: { id: string; at: TagCorner }): Drawing {
  const { value, ratio, stage, geometry, words } = s;
  const W = geometry.width;
  const H = geometry.height;
  const onStage = (p: Place): Place => toStage(value, ratio, stage, p);
  const px = (p: Place): Place => ({ x: p.x * W, y: p.y * H });
  const share = (p: Place): Place => ({ x: W ? p.x / W : 0, y: H ? p.y / H : 0 });
  // From the arrangement straight to pixels, for the many points of an outline: worked out once and not for each of them,
  // since every place goes the same way (a turn, one scale and a shift).
  const o = px(onStage({ x: 0, y: 0 }));
  const ox = px(onStage({ x: 1, y: 0 }));
  const oy = px(onStage({ x: 0, y: 1 }));
  const [xx, xy, yx, yy] = [ox.x - o.x, ox.y - o.y, oy.x - o.x, oy.y - o.y];
  const unit = Math.max(Math.hypot(xx, xy), Math.hypot(yx, yy));
  const outline = (l: Light, radii: number): string =>
    pathOf(outlineOf(l, radii, outlinePoints(l, radii, unit)).map((p) => ({ x: o.x + xx * p.x + yx * p.y, y: o.y + xy * p.x + yy * p.y })));
  const locked = new Set(s.locked);
  const chosen = new Set(s.chosen);
  const one = s.chosen.length === 1 ? lightOf(value, s.chosen[0]!) : undefined;
  const wide = stage.right - stage.left;
  const tall = stage.bottom - stage.top;
  const frame = { x: (-stage.left / wide) * W, y: (-stage.top / tall) * H, w: (ratio / wide) * W, h: (1 / tall) * H };
  const spots: Spot[] = [];

  const outlines = value.lights.map((l) => ({
    id: l.id,
    d: outline(l, 1),
    chosen: chosen.has(l.id),
    off: l.on === false || locked.has(l.id),
    shadow: l.strength < 0,
  }));

  value.lights.forEach((l, index) => {
    if (locked.has(l.id)) return;
    spots.push({
      key: `move:${l.id}`,
      grip: 'move',
      kind: 'point',
      at: onStage(l),
      label: nameOf(value, l.id, words),
      text: words.place(l.x, l.y),
      light: l.id,
      colour: colourOfLight(value, l),
      tag: String(index + 1),
      selected: chosen.has(l.id),
      range: { now: l.x, min: -LIMITS.place, max: value.aspect + LIMITS.place },
    });
  });

  let feather: string | null = null;
  if (one && !locked.has(one.id)) {
    feather = outline(one, 2);
    const a = (one.angle * Math.PI) / 180;
    const along = { x: Math.cos(a), y: Math.sin(a) };
    const across = { x: -along.y, y: along.x };
    const at = (u: number, v: number): Place => ({ x: one.x + along.x * u + across.x * v, y: one.y + along.y * u + across.y * v });
    const body = px(onStage(one));
    const far = (p: Place): boolean => {
      const q = px(onStage(p));
      return Math.hypot(q.x - body.x, q.y - body.y) >= s.near;
    };
    // An end is a square (an outline's end), a side a ring (a radius across), the bend a dot on its curve.
    for (const side of [1, -1] as const) {
      const end = at(side * one.rx, 0);
      if (far(end)) spots.push({ key: `length:${side}`, grip: 'length', kind: 'shape', at: onStage(end), label: words.length, text: n2(one.rx), light: one.id, side });
    }
    const curve = (v: number): number => ((one.bend ?? 0) + (one.sBend ?? 0) * v) * v * v;
    if (s.bend) {
      const p = at(curve(one.ry), one.ry);
      if (far(p)) spots.push({ key: 'bend', grip: 'bend', kind: 'path', at: onStage(p), label: words.bend, text: `${n2(one.bend ?? 0)}, ${n2(one.sBend ?? 0)}`, light: one.id });
    } else
      for (const side of [1, -1] as const) {
        const p = at(curve(side * one.ry), side * one.ry);
        if (far(p)) spots.push({ key: `width:${side}`, grip: 'width', kind: 'ring', at: onStage(p), label: words.width, text: n2(one.ry), light: one.id, side });
      }
    // The knob: the scope's distance past the end, along the light's axis as drawn.
    const end = px(onStage(at(one.rx, 0)));
    const beyond = px(onStage(at(one.rx + 0.01, 0)));
    const dl = Math.hypot(beyond.x - end.x, beyond.y - end.y) || 1;
    const knob = { x: end.x + ((beyond.x - end.x) / dl) * s.away, y: end.y + ((beyond.y - end.y) / dl) * s.away };
    spots.push({ key: 'angle', grip: 'angle', kind: 'knob', at: share(knob), stalk: share(end), label: words.angle, text: `${n2(one.angle)}°`, light: one.id });
    // Its number stands at the corner of its body facing most away from the knob and its stalk (the first of these,
    // the upper right, when two face as far). Where it stood last, it stays, unless another corner faces away by
    // TAG_KEEP degrees more: a knob held on a diagonal does not make it flicker from corner to corner.
    const towards = { x: (beyond.x - end.x) / dl, y: (beyond.y - end.y) / dl };
    const corners: [TagCorner, number, number][] = [['top-right', 1, -1], ['top-left', -1, -1], ['bottom-right', 1, 1], ['bottom-left', -1, 1]];
    const away = (c: [TagCorner, number, number]): number => (Math.acos(Math.max(-1, Math.min(1, (c[1] * towards.x + c[2] * towards.y) / Math.SQRT2))) * 180) / Math.PI;
    let best = corners[0]!;
    for (const c of corners) if (away(c) > away(best) + 1e-6) best = c;
    const kept = was && was.id === one.id ? corners.find((c) => c[0] === was.at) : undefined;
    if (kept && away(best) <= away(kept) + TAG_KEEP) best = kept;
    const mine = spots.find((spot) => spot.key === `move:${one.id}`);
    if (mine) mine.tagAt = best[0];
  }

  let whole: string | null = null;
  if (s.chosen.length === 0) {
    const corners = [
      { x: 0, y: 0 },
      { x: value.aspect, y: 0 },
      { x: value.aspect, y: 1 },
      { x: 0, y: 1 },
    ];
    whole = pathOf(corners.map((c) => px(onStage(c))));
    spots.push({ key: 'zoom', grip: 'zoom', kind: 'shape', at: onStage(corners[2]!), label: words.zoom, text: n2(value.zoom) });
    const top = px(onStage({ x: value.aspect / 2, y: 0 }));
    const mid = px(onStage({ x: value.aspect / 2, y: 0.5 }));
    const dl = Math.hypot(top.x - mid.x, top.y - mid.y) || 1;
    const knob = { x: top.x + ((top.x - mid.x) / dl) * s.away, y: top.y + ((top.y - mid.y) / dl) * s.away };
    spots.push({ key: 'turn', grip: 'turn', kind: 'knob', at: share(knob), stalk: share(top), label: words.turn, text: `${n2(value.turn)}°` });
  }
  return { frame, whole, outlines, feather, spots };
}

/** The value a grip's drag reaches at a place of the picture (shares of the stage), from where the gesture began. */
function gripValue(spot: Spot, s: Session, at: Place, mods: Mods, ratio: number, moving: readonly string[]): LightsValue {
  const from = s.from;
  const arr = fromStage(from, ratio, s.stage, at);
  const light = spot.light ? lightOf(from, spot.light) : undefined;
  switch (spot.grip) {
    case 'move': {
      if (!light) return from;
      const start = fromStage(from, ratio, s.stage, toStage(from, ratio, s.stage, light));
      return moveLights(from, moving, arr.x - start.x, arr.y - start.y);
    }
    case 'length':
    case 'width':
    case 'bend':
    case 'angle': {
      if (!light) return from;
      const a = (light.angle * Math.PI) / 180;
      const dx = arr.x - light.x;
      const dy = arr.y - light.y;
      const along = Math.cos(a) * dx + Math.sin(a) * dy;
      const across = -Math.sin(a) * dx + Math.cos(a) * dy;
      return changeLights(from, [light.id], (l) => {
        if (spot.grip === 'length') {
          if (!mods.alt) return { ...l, rx: Math.abs(along) };
          // ⌥: about the other end, which stays where it is.
          const side = spot.side ?? 1;
          const shift = (along - side * l.rx) / 2;
          return { ...l, rx: Math.abs(along + side * l.rx) / 2, x: l.x + Math.cos(a) * shift, y: l.y + Math.sin(a) * shift };
        }
        if (spot.grip === 'width') return { ...l, ry: Math.abs(across) };
        if (spot.grip === 'bend') {
          const ry = Math.max(LIMITS.radius[0], l.ry);
          // The handle stands where the outline crosses v = ry: u = (bend + sBend × ry) × ry².
          if (mods.alt) return { ...l, sBend: (along / (ry * ry) - (l.bend ?? 0)) / ry };
          return { ...l, bend: along / (ry * ry) - (l.sBend ?? 0) * ry };
        }
        const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
        return { ...l, angle: mods.shift ? Math.round(deg / 15) * 15 : Math.round(deg * 10) / 10 };
      });
    }
    case 'zoom':
    case 'turn': {
      // About the arrangement's middle, in heights of the frame.
      const mid = lightsToFrame(from, ratio, { x: from.aspect / 2, y: 0.5 });
      const m = { x: mid.x * ratio, y: mid.y };
      const onFrame = (p: Place): Place => ({ x: s.stage.left + p.x * (s.stage.right - s.stage.left), y: s.stage.top + p.y * (s.stage.bottom - s.stage.top) });
      const p = onFrame(at);
      // Measured from the value the gesture began with, never from the handle as drawn now: a consumer that applies
      // each input draws the knob turned already, and an angle taken from there would count each move's turn twice
      // over. The corner zooms; the knob lies on the ray from the middle through the top's middle, so that ray's
      // angle is the knob's.
      const q = onFrame(toStage(from, ratio, s.stage, spot.grip === 'zoom' ? { x: from.aspect, y: 1 } : { x: from.aspect / 2, y: 0 }));
      if (spot.grip === 'zoom') {
        const d0 = Math.hypot(q.x - m.x, q.y - m.y) || 1;
        return wholeInLimits({ ...from, zoom: from.zoom * (Math.hypot(p.x - m.x, p.y - m.y) / d0) }, ratio, from);
      }
      const turned = from.turn + ((Math.atan2(p.y - m.y, p.x - m.x) - Math.atan2(q.y - m.y, q.x - m.x)) * 180) / Math.PI;
      return wholeInLimits({ ...from, turn: mods.shift ? Math.round(turned / 15) * 15 : Math.round(turned * 10) / 10 }, ratio, from);
    }
  }
}

const labelOf = (grip: Grip, words: PictureMessages, alt: boolean): string =>
  ({ move: words.move, length: words.length, width: words.width, bend: alt ? words.sBend : words.bend, angle: words.angle, zoom: words.zoom, turn: words.turn })[grip];

// -------------------------------------------------------------------------------------------- the control's core

type Control = {
  /** The value drawn now: a gesture's, or the one the control was given. */
  now(): LightsValue;
  session(): Session | null;
  input(next: LightsValue, gesture: string, label: string, what: string): void;
  /** The gesture's one commit, and what the application answers. */
  commit(gesture: string): unknown;
  /** Ends a gesture with no commit; `to` is what is drawn after it (default the value it began from). */
  cancel(gesture: string, to?: LightsValue): void;
  /** A change of its own, one commit (a tool, a line of a menu, a list's switch), and what the application answers. */
  apply(next: LightsValue | null, label: string, what: string, kind?: 'set' | 'key' | 'menu'): unknown;
  choose(ids: readonly string[]): void;
  chosen(): readonly string[];
  /** The ids among these whose lights are not locked: the only ones a tool or a grip changes. */
  free(ids: readonly string[]): string[];
  stage(): Stage;
};

/** The actions a handle or a row calls, kept in one object that does not change, so they never draw again for it. */
type Acts = {
  press(spot: Spot, mods: Mods): void;
  input(spot: Spot, at: Place, mods: Mods, gesture: string): void;
  commit(gesture: string): void;
  cancel(gesture: string): void;
  menu(id: string): MenuEntry[];
};

// ---------------------------------------------------------------------------------------------- painting by style

/** Writes a value's number into a Value drawn by React, as Value itself writes it while it is dragged. */
function writeNumber(root: Element | null, n: number, spec: { step: number; min?: number; max?: number; unit?: string; look?: string }, units: Messages['units'], locale: string): void {
  if (!root || !Number.isFinite(n)) return;
  const text = writeValue(n, { locale, decimals: decimalsOf(spec.step), precision: precisionOf(spec.step) });
  const word = spec.unit ? (units[spec.unit] ?? spec.unit) : '';
  // A row under a finger shows its number as the readout that opens its dial.
  const figure = root.querySelector<HTMLElement>('.pu-value-row__figure');
  if (figure) {
    figure.textContent = text;
    return;
  }
  if (spec.look === 'track') {
    const well = root.querySelector<HTMLElement>('.pu-value__well');
    const number = root.querySelector<HTMLElement>('.pu-value__number');
    const fill = root.querySelector<HTMLElement>('.pu-value__fill');
    if (number) number.textContent = text;
    if (fill) {
      const { left, width } = fillOf(n, spec.min, spec.max);
      fill.style.left = `${Number(left.toFixed(4))}%`;
      fill.style.width = `${Number(width.toFixed(4))}%`;
    }
    well?.setAttribute('aria-valuenow', String(n));
    well?.setAttribute('aria-valuetext', word ? `${text} ${word}` : text);
    return;
  }
  const input = root.querySelector<HTMLInputElement>('input.pu-value__input');
  if (!input) return;
  if (input.ownerDocument.activeElement !== input) input.value = text;
  input.setAttribute('aria-valuenow', String(n));
  input.setAttribute('aria-valuetext', word ? `${text} ${word}` : text);
}

// ------------------------------------------------------------------------------------------ the picture's overlay

/** One handle of the picture, drawn again only when what it shows changes (never for a move of another light). */
const SpotHandle = memo(
  function SpotHandle(props: { spot: Spot; acts: Acts; place(key: string, el: HTMLButtonElement | null): void }): JSX.Element {
    const { spot, acts } = props;
    return h(Handle, {
      ref: (el: HTMLButtonElement | null) => props.place(spot.key, el),
      kind: spot.kind,
      x: spot.at.x,
      y: spot.at.y,
      label: spot.label,
      value: spot.text,
      ...(spot.stalk ? { stalk: spot.stalk } : {}),
      ...(spot.colour ? { colour: spot.colour } : {}),
      ...(spot.tag ? { tag: spot.tag } : {}),
      ...(spot.tagAt ? { tagAt: spot.tagAt } : {}),
      ...(spot.range ? { range: spot.range } : {}),
      ...(spot.grip === 'move' ? { selected: Boolean(spot.selected), menu: () => acts.menu(spot.light!) } : {}),
      onPress: (mods) => acts.press(spot, mods),
      onInput: (at, mods, gesture) => acts.input(spot, at, mods, gesture),
      onCommit: (c) => acts.commit(c.gesture),
      onCancel: (_from, gesture) => acts.cancel(gesture),
    });
  },
  (a, b) => {
    const x = a.spot;
    const y = b.spot;
    return (
      a.acts === b.acts &&
      x.key === y.key &&
      x.kind === y.kind &&
      x.at.x === y.at.x &&
      x.at.y === y.at.y &&
      x.stalk?.x === y.stalk?.x &&
      x.stalk?.y === y.stalk?.y &&
      x.label === y.label &&
      x.text === y.text &&
      x.colour === y.colour &&
      x.tag === y.tag &&
      x.tagAt === y.tagAt &&
      x.selected === y.selected &&
      x.range?.now === y.range?.now &&
      x.range?.max === y.range?.max
    );
  },
);

type OverlayProps = {
  scene: Omit<Scene, 'geometry'>;
  control: Control;
  store: LiveStore;
  menuOf(id: string): MenuEntry[];
  pictureMenu(at: Place): MenuEntry[];
};

/** The handles, outlines and lines over the picture. Drawn by React at rest; moved by style during a gesture. */
function Overlay(props: OverlayProps): JSX.Element {
  const geometry = useContext(FrameContext)!;
  const scene: Scene = { ...props.scene, geometry };
  // The last drawing, kept by what it was drawn from: the painter and a render of the same value share it.
  const kept = useRef<{ key: unknown[]; drawing: Drawing } | null>(null);
  const tagWas = useRef<{ id: string; at: TagCorner } | null>(null);
  const drawn = (sc: Scene): Drawing => {
    const key = [sc.value, sc.stage.left, sc.stage.top, sc.stage.right, sc.stage.bottom, sc.chosen.join(' '), sc.locked.join(' '), sc.bend, sc.away, sc.near, sc.geometry.width, sc.geometry.height, sc.words, sc.ratio];
    const k = kept.current;
    if (k && k.key.length === key.length && k.key.every((x, i) => x === key[i])) return k.drawing;
    const drawing = drawingOf(sc, tagWas.current ?? undefined);
    kept.current = { key, drawing };
    const tagged = drawing.spots.find((spot) => spot.tagAt && spot.light);
    tagWas.current = tagged ? { id: tagged.light!, at: tagged.tagAt! } : null;
    return drawing;
  };
  const drawing = drawn(scene);
  const latest = useLatest({ props, scene, drawing, drawn });
  const handles = useRef(new Map<string, HTMLButtonElement>());
  const lines = useRef(new Map<string, SVGPathElement>());
  /** Whether what is on the picture was last painted by style from a value React has not drawn. */
  const painted = useRef(false);
  const ground = useRef<HTMLDivElement | null>(null);
  const area = useRef<HTMLDivElement | null>(null);
  const menu = useMenuPlace();
  const menuPlace = useRef<Place | null>(null);
  const { control } = props;
  const line = (key: string) => (el: SVGPathElement | null) => void (el ? lines.current.set(key, el) : lines.current.delete(key));

  /** Writes a line only where it has changed: a light that is not in the hand is not drawn anew. */
  const trace = (key: string, d: string): void => {
    const el = lines.current.get(key);
    if (el && el.getAttribute('d') !== d) el.setAttribute('d', d);
  };

  // During a gesture: the same drawing, worked out from the value being drawn now, written by style.
  useEffect(
    () =>
      props.store.subscribe(() => {
        const { scene: sc } = latest.current;
        const value = props.store.read().value;
        // At rest, the value React has just drawn needs nothing; after a gesture painted others, it is put back.
        if (value === sc.value && !painted.current) return;
        painted.current = value !== sc.value;
        const next = latest.current.drawn({ ...sc, value, stage: control.stage() });
        for (const spot of next.spots) {
          const el = handles.current.get(spot.key);
          if (!el) continue;
          placeHandle(el, spot.at, sc.geometry, spot.stalk ? { element: el.querySelector<HTMLElement>('.pu-handle__stalk'), from: spot.stalk } : null);
          el.setAttribute('aria-valuetext', spot.text);
          el.setAttribute('aria-label', `${spot.label}, ${spot.text}`);
          if (spot.range) el.setAttribute('aria-valuenow', String(spot.range.now));
          if (spot.colour) el.querySelector<HTMLElement>('.pu-handle__mark')?.style.setProperty('--pu-handle-colour', spot.colour);
          if (spot.tag) el.querySelector<HTMLElement>('.pu-handle__tag')?.setAttribute('data-at', spot.tagAt ?? 'top-right');
        }
        for (const o of next.outlines) {
          trace(`o:${o.id}`, o.d);
          trace(`u:${o.id}`, o.d);
        }
        for (const key of ['feather', 'whole'] as const) {
          const d = next[key];
          if (!d) continue;
          trace(key, d);
          trace(`${key}-under`, d);
        }
      }),
    [props.store, control, latest],
  );

  // Drag the empty picture with a pointer: shift the whole (under a finger two fingers do it, and one scrolls on).
  const shift = usePointerDrag<HTMLDivElement>({
    accept: (at) => at.pointerType !== 'touch' && latest.current.scene.geometry.width > 0 && !latest.current.scene.geometry.twoFingers(),
    onMove: (at) => {
      const { scene: sc } = latest.current;
      const s = control.session();
      const from = s && s.gesture === at.gesture ? s.from : control.now();
      const stage = s?.stage ?? sc.stage;
      const dx = ((at.dx / sc.geometry.width) * (stage.right - stage.left)) / sc.ratio;
      const dy = (at.dy / sc.geometry.height) * (stage.bottom - stage.top);
      control.input(wholeInLimits({ ...from, x: from.x + dx, y: from.y + dy }, sc.ratio, from), at.gesture, sc.words.shift, '');
    },
    onEnd: (at, moved) => {
      if (moved) control.commit(at.gesture);
    },
    onCancel: (gesture) => control.cancel(gesture),
  });

  const hold = useLongPress((at) => {
    if (at.target !== ground.current && at.target !== area.current) return;
    const { scene: sc } = latest.current;
    const r = ground.current!.getBoundingClientRect();
    const share = { x: r.width ? (at.x - r.left) / r.width : 0.5, y: r.height ? (at.y - r.top) / r.height : 0.5 };
    menuPlace.current = fromStage(sc.value, sc.ratio, sc.stage, share);
    shift.cancel();
    menu.open(placeOf(at));
  });

  // The keys on a light's body: the arrows move every chosen light that is free by the arrangement's units (one
  // commit a press); Space and ↵ choose it (⇧ adds).
  const keys = useRef<{ gesture: string } | null>(null);
  // Arrows still down when Esc took their move back: their repeats start nothing until a key is freshly pressed.
  const [escaped] = useState(escapedKey);
  const onKeyDownCapture = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const id = (event.target as Element).getAttribute?.('data-light');
    if (!id || event.metaKey || event.ctrlKey) return;
    if (event.key === 'Escape' && keys.current) {
      const k = keys.current;
      keys.current = null;
      escaped.escaped();
      // Esc while an arrow is held: the move is taken back and nothing is committed; the choice stays (a second Esc
      // chooses none, as ever). A run already ended by another gesture (a drag that began while the key was down,
      // and committed it first) is only forgotten: Esc does what it does at rest.
      if (control.session()?.gesture === k.gesture) {
        event.preventDefault();
        event.stopPropagation();
        control.cancel(k.gesture);
        return;
      }
    }
    const words = latest.current.scene.words;
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      const chosen = control.chosen();
      if (event.shiftKey) control.choose(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
      else control.choose([id]);
      return;
    }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!dir) return;
    event.preventDefault();
    event.stopPropagation();
    if (escaped.ignores(event)) return;
    const step = event.shiftKey ? 0.1 : event.altKey ? 0.001 : 0.01;
    const chosen = control.chosen();
    const ids = chosen.includes(id) ? control.free(chosen) : [id];
    const k = (keys.current ??= { gesture: nextGesture('key') });
    const now = control.now();
    control.input(moveLights(now, ids, dir[0]! * step, dir[1]! * step), k.gesture, words.move, ids.length === 1 ? nameOf(now, ids[0]!, words) : words.lightsCount(ids.length));
  };
  const endKeys = (): void => {
    const k = keys.current;
    keys.current = null;
    if (k) control.commit(k.gesture);
  };

  // What the handles call: made once, reading the latest scene, so a handle never draws again for them.
  const acts = useMemo<Acts>(
    () => ({
      press: (spot, mods) => {
        if (spot.grip !== 'move' || !spot.light) return;
        const chosen = control.chosen();
        const id = spot.light;
        if (mods.shift) control.choose(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
        else if (!chosen.includes(id)) control.choose([id]);
      },
      input: (spot, at, mods, gesture) => {
        const s = control.session();
        const sc = latest.current.scene;
        const base: Session = s && s.gesture === gesture ? s : { gesture, from: control.now(), back: control.now, value: control.now(), label: '', what: '', stage: control.stage(), seen: control.now(), moving: new Set(), answering: false, sentAt: new Map(), behind: [] };
        const chosen = control.chosen();
        const moving = spot.light && chosen.includes(spot.light) ? control.free(chosen) : spot.light ? [spot.light] : [];
        const next = gripValue(spot, base, at, mods, sc.ratio, moving);
        const what = spot.grip === 'move' && moving.length > 1 ? sc.words.lightsCount(moving.length) : spot.light ? nameOf(base.from, spot.light, sc.words) : '';
        control.input(next, gesture, labelOf(spot.grip, sc.words, mods.alt), what);
      },
      commit: (gesture) => control.commit(gesture),
      cancel: (gesture) => control.cancel(gesture),
      menu: (id) => latest.current.props.menuOf(id),
    }),
    [control, latest],
  );
  const place = useMemo(
    () => (key: string, el: HTMLButtonElement | null) => {
      if (!el) {
        handles.current.delete(key);
        return;
      }
      handles.current.set(key, el);
      if (key.startsWith('move:')) el.setAttribute('data-light', key.slice(5));
    },
    [],
  );

  const { words } = scene;
  const groundProps = ownEvents({
    ...hold.handlers,
    onContextMenu: (event: Parameters<typeof hold.handlers.onContextMenu>[0]) => {
      event.preventDefault();
      event.stopPropagation();
      hold.handlers.onContextMenu(event);
    },
  });
  const pct = (n: number, of: number) => `${of ? Math.round((n / of) * 1e5) / 1e3 : 0}%`;
  return h(
    'div',
    {
      className: 'pu-lights__over',
      ...ownEvents({
        onKeyDownCapture,
        onKeyUpCapture: (event: ReactKeyboardEvent<HTMLDivElement>) => {
          if (event.key.startsWith('Arrow')) endKeys();
        },
        onBlurCapture: endKeys,
      }),
    },
    // The stage round the frame lets a finger scroll the page on (pan-y); the frame's own area does not.
    h('div', { ref: joinRefs<HTMLDivElement | null>(ground, shift.ref), className: 'pu-lights__ground', ...groundProps }),
    geometry.width > 0
      ? h('div', {
          ref: joinRefs<HTMLDivElement | null>(area, shift.ref),
          className: 'pu-lights__frame-area',
          style: { left: pct(drawing.frame.x, geometry.width), top: pct(drawing.frame.y, geometry.height), width: pct(drawing.frame.w, geometry.width), height: pct(drawing.frame.h, geometry.height) },
          ...groundProps,
        })
      : null,
    geometry.width > 0
      ? h(
          'svg',
          { className: 'pu-lights__lines', width: geometry.width, height: geometry.height, viewBox: `0 0 ${geometry.width} ${geometry.height}`, 'aria-hidden': true },
          h('rect', { className: 'pu-lights__frame-line', x: drawing.frame.x, y: drawing.frame.y, width: drawing.frame.w, height: drawing.frame.h }),
          drawing.whole ? h('path', { ref: line('whole-under'), className: 'pu-lights__under', d: drawing.whole }) : null,
          drawing.whole ? h('path', { ref: line('whole'), className: 'pu-lights__whole', d: drawing.whole }) : null,
          drawing.outlines.map((o) => h('path', { key: `u:${o.id}`, ref: line(`u:${o.id}`), className: 'pu-lights__under', d: o.d, 'data-off': o.off || undefined })),
          drawing.outlines.map((o) =>
            h('path', {
              key: `o:${o.id}`,
              ref: line(`o:${o.id}`),
              className: 'pu-lights__outline',
              d: o.d,
              'data-chosen': o.chosen || undefined,
              'data-off': o.off || undefined,
              'data-shadow': o.shadow || undefined,
            }),
          ),
          drawing.feather ? h('path', { ref: line('feather-under'), className: 'pu-lights__under', d: drawing.feather }) : null,
          drawing.feather ? h('path', { ref: line('feather'), className: 'pu-lights__feather', d: drawing.feather }) : null,
        )
      : null,
    drawing.spots.map((spot) => h(SpotHandle, { key: spot.key, spot, acts, place })),
    menu.place && menuPlace.current ? partMenu(props.pictureMenu(menuPlace.current), menu.place, words.lights, ground.current, menu.close) : null,
  );
}

// --------------------------------------------------------------------------------------------- the frame's picture

function Picture(props: { value: LightsValue; ratio: number; stage: Stage; store: LiveStore; draw: LightsProps['picture']; label?: string | undefined }): JSX.Element {
  const geometry = useContext(FrameContext);
  const { stage, ratio } = props;
  const wide = stage.right - stage.left;
  const tall = stage.bottom - stage.top;
  const width = geometry ? (geometry.width * ratio) / wide : 0;
  const height = geometry ? geometry.height / tall : 0;
  const pct = (n: number) => `${Math.round(n * 1e4) / 100}%`;
  return h(
    'div',
    {
      className: 'pu-lights__picture',
      style: { left: pct(-stage.left / wide), top: pct(-stage.top / tall), width: pct(ratio / wide), height: pct(1 / tall) },
    },
    h(LiveLightsContext.Provider, { value: props.store }, props.draw ? props.draw(props.value, { width, height }) : h(PlainLights, { value: props.value, ratio, ...(props.label ? { label: props.label } : {}) })),
  );
}

// -------------------------------------------------------------------------------------------------- the sequence

/** The sequence as a bar, each light's tone ticked on it; the ticks follow a gesture by style. */
const Sequence = memo(function Sequence(props: { value: LightsValue; store: LiveStore; ratio: number; chosen: readonly string[]; render: LightsProps['renderSequence'] }): JSX.Element {
  const { value, ratio } = props;
  const ticks = useRef(new Map<string, HTMLElement>());
  const toneOf = (v: LightsValue, l: Light): number => Math.min(1, Math.max(0, fieldAt(v, ratio, lightsToFrame(v, ratio, l)) || 0));
  useEffect(
    () =>
      props.store.subscribe(() => {
        const now = props.store.read().value;
        for (const l of now.lights) {
          const el = ticks.current.get(l.id);
          if (el) el.style.left = `${Math.round(toneOf(now, l) * 1e4) / 100}%`;
        }
      }),
    [props.store, ratio],
  );
  // The colours the picture is read through, as the lights read them: the bar never shows another answer.
  const read = sequenceStops(value.sequence, value.ground);
  const stops = (read.length === 1 ? [read[0]!, [1, read[0]![1]] as const] : read).map(([at, colour]) => `${colour} ${Math.round(at * 1e4) / 100}%`).join(', ');
  return h(
    'div',
    { className: 'pu-lights__sequence', 'data-reading': value.reading },
    value.reading === 'sequence'
      ? h(
          'div',
          { className: 'pu-lights__bar', style: { backgroundImage: `linear-gradient(in oklab to right, ${stops || 'transparent, transparent'})` }, 'aria-hidden': true },
          value.lights.map((l) =>
            h('span', {
              key: l.id,
              ref: (el: HTMLElement | null) => void (el ? ticks.current.set(l.id, el) : ticks.current.delete(l.id)),
              className: 'pu-lights__tick',
              'data-chosen': props.chosen.includes(l.id) || undefined,
              'data-off': l.on === false || undefined,
              style: { left: `${Math.round(toneOf(value, l) * 1e4) / 100}%` },
            }),
          ),
        )
      : null,
    props.render ? props.render(value.sequence) : null,
  );
});

// ------------------------------------------------------------------------------------------------------ the list

const STRENGTH = { step: 0.01, min: LIMITS.strength[0], max: LIMITS.strength[1], look: 'track' } as const;

type ListProps = {
  value: LightsValue;
  store: LiveStore;
  control: Control;
  chosen: readonly string[];
  locked: readonly string[];
  onLock: LightsProps['onLock'];
  words: PictureMessages;
  menuOf(id: string): MenuEntry[];
};

/** The column a key moves through in a row: the name, the strength, the lock, the eye. */
type Cell = 'name' | 'amount' | 'lock' | 'eye';

function List(props: ListProps): JSX.Element {
  const { value, store, control, words, chosen } = props;
  const messages = useMessages();
  const [focused, setFocused] = useState<string | null>(null);
  const rows = useRef(new Map<string, HTMLElement>());
  const menu = useMenuPlace();
  const menuFor = useRef<{ id: string; from: HTMLElement | null } | null>(null);
  const current = value.lights.some((l) => l.id === focused) ? focused : (chosen[0] ?? value.lights[0]?.id ?? null);
  const locked = new Set(props.locked);
  const latest = useLatest({ value, words, locked: props.locked, onLock: props.onLock });

  // The amounts follow a gesture by style (a strength dragged in the numbers).
  useEffect(
    () =>
      store.subscribe(() => {
        const now = store.read().value;
        const doc = rows.current.values().next().value?.ownerDocument;
        const locale = doc?.documentElement.lang || 'en';
        for (const l of now.lights) writeNumber(rows.current.get(l.id)?.closest('[role="row"]')?.querySelector('.pu-lights__amount') ?? null, l.strength, STRENGTH, messages.units, locale);
      }),
    [store, messages.units],
  );

  const acts = useMemo(
    () => ({
      cellOf(id: string, cell: Cell): HTMLElement | null {
        const row = rows.current.get(id)?.closest('[role="row"]');
        if (!row) return null;
        if (cell === 'name') return rows.current.get(id) ?? null;
        if (cell === 'amount') return row.querySelector<HTMLElement>('.pu-lights__amount [role="slider"]');
        return row.querySelector<HTMLElement>(`[data-cell="${cell}"] button`);
      },
      focus(id: string, cell: Cell = 'name'): void {
        setFocused(id);
        acts.cellOf(id, cell)?.focus({ preventScroll: false });
      },
      pick(id: string, add: boolean): void {
        setFocused(id);
        const now = control.chosen();
        if (add) control.choose(now.includes(id) ? now.filter((x) => x !== id) : [...now, id]);
        else control.choose([id]);
      },
      openMenu(id: string, place: MenuPlace, from: HTMLElement | null): void {
        menuFor.current = { id, from };
        menu.open(place);
      },
      key(event: ReactKeyboardEvent<HTMLElement>, id: string, cell: Cell): void {
        const { value: v, words: w } = latest.current;
        const at = v.lights.findIndex((l) => l.id === id);
        const cells: Cell[] = ['name', 'amount', ...(props.onLock ? (['lock'] as const) : []), 'eye'];
        const rtl = isRtl(event.currentTarget);
        if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
          // Its strength is a number, and answered with its own menu.
          if (event.defaultPrevented) return;
          event.preventDefault();
          acts.openMenu(id, placeAt(event.currentTarget), event.currentTarget);
          return;
        }
        // The strength's own arrows change it; the grid's keys are every other cell's.
        if (cell === 'amount') return;
        if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && !event.metaKey && !event.ctrlKey) {
          event.preventDefault();
          const by = event.key === 'ArrowUp' ? -1 : 1;
          if (event.altKey && cell === 'name') {
            // ⌥ ↑ ↓: the light moves up or down the order, and keeps the keyboard.
            control.apply(reorderLight(v, id, by), w.order, nameOf(v, id, w), 'key');
            return;
          }
          const next = v.lights[at + by];
          if (next) acts.focus(next.id, cell);
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          const by = (event.key === 'ArrowRight') !== rtl ? 1 : -1;
          const next = cells[cells.indexOf(cell) + by];
          if (next) acts.focus(id, next);
        } else if (event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          const next = event.key === 'Home' ? v.lights[0] : v.lights[v.lights.length - 1];
          if (next) acts.focus(next.id, cell);
        } else if ((event.key === ' ' || event.key === 'Enter') && cell === 'name') {
          event.preventDefault();
          acts.pick(id, event.shiftKey);
        }
      },
      strength(id: string, n: number, gesture: string, done: boolean): unknown {
        const v = latest.current.value;
        const name = nameOf(v, id, latest.current.words);
        const next = changeLights(control.now(), [id], (x) => ({ ...x, strength: n }));
        if (done && control.session()?.gesture !== gesture) return control.apply(next, latest.current.words.strength, name, 'set');
        control.input(next, gesture, latest.current.words.strength, name);
        return done ? control.commit(gesture) : undefined;
      },
      cancel(gesture: string): void {
        control.cancel(gesture);
      },
      // A button does what its label says: "Switch off" switches the light off, and does nothing if it is off already
      // (its row drawn before the light was switched: apply commits nothing that changes nothing).
      on(id: string, on: boolean): void {
        const v = control.now();
        const w = latest.current.words;
        control.apply(switchLight(v, id, on), on ? w.switchOn : w.switchOff, nameOf(v, id, w), 'set');
      },
      lock(id: string, locked: boolean): void {
        if (latest.current.locked.includes(id) === locked) return;
        latest.current.onLock?.(id, locked);
      },
      row(id: string, el: HTMLElement | null): void {
        if (el) rows.current.set(id, el);
        else rows.current.delete(id);
      },
    }),
    // The callbacks read the latest value; only whether there is a lock button changes the cells.
    [control, latest, Boolean(props.onLock)],
  );

  return h(
    Fragment,
    null,
    h(
      'div',
      { className: 'pu-lights__list', role: 'grid', 'aria-label': words.lights, 'aria-multiselectable': true, 'aria-rowcount': value.lights.length, 'aria-colcount': props.onLock ? 4 : 3 },
      value.lights.map((l, index) =>
        h(ListRow, {
          key: l.id,
          light: l,
          index,
          name: nameOf(value, l.id, words),
          swatch: colourOfLight(value, l),
          chosen: chosen.includes(l.id),
          locked: locked.has(l.id),
          active: current === l.id,
          lockable: Boolean(props.onLock),
          words,
          acts,
        }),
      ),
    ),
    menu.place && menuFor.current ? partMenu(props.menuOf(menuFor.current.id), menu.place, words.lights, menuFor.current.from, menu.close) : null,
  );
}

type RowActs = {
  key(event: ReactKeyboardEvent<HTMLElement>, id: string, cell: Cell): void;
  pick(id: string, add: boolean): void;
  openMenu(id: string, place: MenuPlace, from: HTMLElement | null): void;
  /** One light's strength; `done` ends the gesture. What the application answers its commit. */
  strength(id: string, n: number, gesture: string, done: boolean): unknown;
  cancel(gesture: string): void;
  on(id: string, on: boolean): void;
  lock(id: string, on: boolean): void;
  row(id: string, el: HTMLElement | null): void;
};

type RowProps = {
  light: Light;
  index: number;
  name: string;
  swatch: string;
  chosen: boolean;
  locked: boolean;
  /** The row the keyboard comes back to: its cells are in the order of ⇥, every other row's are not. */
  active: boolean;
  lockable: boolean;
  words: PictureMessages;
  acts: RowActs;
};

/** One light's row: drawn again only when what it shows changes; its amount follows a gesture by style. */
const ListRow = memo(function ListRow(props: RowProps): JSX.Element {
  const { light, name, words, acts } = props;
  const nameCell = useRef<HTMLElement | null>(null);
  const amount = useRef<HTMLDivElement | null>(null);
  const hold = useLongPress((at) => acts.openMenu(light.id, placeOf(at), nameCell.current));
  const tab = props.active ? 0 : -1;
  // The strength's track is a Value: its place in the order of ⇥ is set on it here.
  useBrowserLayoutEffect(() => {
    amount.current?.querySelector<HTMLElement>('[role="slider"]')?.setAttribute('tabindex', String(tab));
  });
  const on = light.on !== false;
  const cellKeys = (cell: Cell) => (event: ReactKeyboardEvent<HTMLElement>) => acts.key(event, light.id, cell);
  return h(
    'div',
    {
      className: 'pu-lights__row',
      role: 'row',
      'aria-rowindex': props.index + 1,
      'aria-selected': props.chosen,
      'data-chosen': props.chosen || undefined,
      'data-off': !on || undefined,
      'data-locked': props.locked || undefined,
    },
    h(
      'div',
      {
        ref: (el: HTMLElement | null) => {
          nameCell.current = el;
          acts.row(light.id, el);
        },
        className: 'pu-lights__name',
        role: 'gridcell',
        tabIndex: tab,
        'aria-label': `${name}${props.chosen ? `, ${words.chosen}` : ''}${props.locked ? `, ${words.locked}` : ''}`,
        ...ownEvents({
          onClick: (event: { shiftKey: boolean; metaKey: boolean }) => acts.pick(light.id, event.shiftKey || event.metaKey),
          onKeyDown: cellKeys('name'),
          ...hold.handlers,
        }),
      },
      h('span', { className: 'pu-lights__swatch', style: { background: props.swatch }, 'aria-hidden': true }),
      h('span', { className: 'pu-lights__word' }, name),
    ),
    h(
      'div',
      { ref: amount, className: 'pu-lights__amount', role: 'gridcell', ...ownEvents({ onKeyDown: cellKeys('amount') }) },
      h(Value, {
        label: words.didTo(words.strength, name),
        look: 'track',
        value: light.strength,
        min: STRENGTH.min,
        max: STRENGTH.max,
        step: STRENGTH.step,
        resetValue: NEW_LIGHT.strength,
        onInput: (n: number, gesture: string) => acts.strength(light.id, n, gesture, false),
        onCommit: (c: Commit<number>) => acts.strength(light.id, c.value, c.gesture, true),
        onCancel: (_from: number, gesture: string) => acts.cancel(gesture),
      }),
    ),
    props.lockable
      ? h(
          'div',
          { className: 'pu-lights__toggle', role: 'gridcell', 'data-cell': 'lock', ...ownEvents({ onKeyDown: cellKeys('lock') }) },
          h(IconButton, { icon: props.locked ? LockIcon : UnlockIcon, label: props.locked ? words.unlock : words.lock, pressed: props.locked, tabIndex: tab, onClick: () => acts.lock(light.id, !props.locked) }),
        )
      : null,
    h(
      'div',
      { className: 'pu-lights__toggle', role: 'gridcell', 'data-cell': 'eye', ...ownEvents({ onKeyDown: cellKeys('eye') }) },
      h(IconButton, { icon: on ? EyeIcon : EyeOffIcon, label: on ? words.switchOff : words.switchOn, tabIndex: tab, onClick: () => acts.on(light.id, !on) }),
    ),
  );
},
// What a row shows: a light moved or turned draws no row again.
(a, b) =>
  a.light.id === b.light.id &&
  a.light.strength === b.light.strength &&
  a.light.on === b.light.on &&
  a.index === b.index &&
  a.name === b.name &&
  a.swatch === b.swatch &&
  a.chosen === b.chosen &&
  a.locked === b.locked &&
  a.active === b.active &&
  a.lockable === b.lockable &&
  a.words === b.words &&
  a.acts === b.acts);

// --------------------------------------------------------------------------------------------------- the numbers

/** The step of the shift's rows. */
const SHIFT_STEP = 0.01;

/**
 * A span's ends on whole steps, inward (the least up, the most down), as the row writes its figures; a value of its
 * own outside them (a stored shift between steps) still stands at an end, as it is.
 */
function onSteps([least, most]: readonly [number, number], now: number, step: number): [number, number] {
  const places = decimalsOf(step);
  const at = (n: number): number => Number(n.toFixed(places));
  let lo = at(Math.ceil(least / step - 1e-9) * step);
  let hi = at(Math.floor(most / step + 1e-9) * step);
  if (lo > hi) [lo, hi] = [least, most];
  const own = Number.isFinite(now) ? now : 0;
  return [Math.min(lo, own), Math.max(hi, own)];
}

type NumberSpec = { field: string; label: string; step: number; min?: number; max?: number; unit?: string; look?: 'track' | 'field'; resetValue: number };

type NumbersProps = {
  value: LightsValue;
  store: LiveStore;
  control: Control;
  chosen: readonly string[];
  words: PictureMessages;
  keyed: LightsProps['keyed'];
  onKey: LightsProps['onKey'];
  renderColour: LightsProps['renderColour'];
  extra: ReactNode;
  ratio: number;
};

/** One number of the panel, drawn again only when its own number (or its state) changes. */
const NumberRow = memo(
  function NumberRow(props: { spec: NumberSpec; value: number; mixed: boolean; keyed: Keyed | undefined; onKey: (() => void) | undefined; acts: { set(spec: NumberSpec, n: number, gesture: string, done: boolean): unknown; cancel(gesture: string): void } }): JSX.Element {
    const { spec, acts } = props;
    return h(
      'div',
      { 'data-lights-number': spec.field, style: { display: 'contents' } },
      h(ValueRow, {
        label: spec.label,
        value: props.value,
        mixed: props.mixed,
        step: spec.step,
        resetValue: spec.resetValue,
        ...(spec.min !== undefined ? { min: spec.min } : {}),
        ...(spec.max !== undefined ? { max: spec.max } : {}),
        ...(spec.unit ? { unit: spec.unit } : {}),
        ...(spec.look ? { look: spec.look } : {}),
        ...(props.keyed ? { keyed: props.keyed } : {}),
        ...(props.onKey ? { onKey: props.onKey } : {}),
        onInput: (n: number, gesture: string) => acts.set(spec, n, gesture, false),
        onCommit: (c: Commit<number>) => acts.set(spec, c.value, c.gesture, true),
        onCancel: (_from: number, gesture: string) => acts.cancel(gesture),
      } as ValueRowProps),
    );
  },
  (a, b) => a.spec === b.spec && a.value === b.value && a.mixed === b.mixed && a.keyed === b.keyed && Boolean(a.onKey) === Boolean(b.onKey) && a.acts === b.acts,
);

function Numbers(props: NumbersProps): JSX.Element {
  const { value, store, control, words, keyed, onKey } = props;
  const messages = useMessages();
  const [open, setOpen] = useState(false);
  const headId = useId();
  const box = useRef<HTMLDivElement | null>(null);
  const chosen = props.chosen.map((id) => lightOf(value, id)).filter((l): l is Light => Boolean(l));
  const ids = chosen.map((l) => l.id);
  const what = chosen.length === 1 ? nameOf(value, chosen[0]!.id, words) : chosen.length > 1 ? words.lightsCount(chosen.length) : words.arrangement;
  const latest = useLatest({ ids, what, value, ratio: props.ratio });

  const lightSpecs = useMemo<NumberSpec[]>(
    () => [
      { field: 'x', label: words.across, step: 0.01, resetValue: value.aspect / 2 },
      { field: 'y', label: words.down, step: 0.01, resetValue: 0.5 },
      { field: 'rx', label: words.length, step: 0.01, min: LIMITS.radius[0], max: LIMITS.radius[1], resetValue: NEW_LIGHT.rx },
      { field: 'ry', label: words.width, step: 0.01, min: LIMITS.radius[0], max: LIMITS.radius[1], resetValue: NEW_LIGHT.ry },
      { field: 'angle', label: words.angle, step: 1, min: -180, max: 180, unit: '°', resetValue: 0 },
      { field: 'strength', label: words.strength, step: 0.01, min: LIMITS.strength[0], max: LIMITS.strength[1], look: 'track', resetValue: NEW_LIGHT.strength },
      { field: 'bend', label: words.bend, step: 0.1, min: LIMITS.bend[0], max: LIMITS.bend[1], resetValue: 0 },
      { field: 'sBend', label: words.sBend, step: 0.1, min: LIMITS.sBend[0], max: LIMITS.sBend[1], resetValue: 0 },
    ],
    [words, value.aspect],
  );
  // The shift's rows move within what its limit allows now, by the zoom, the turn, the aspect and the other side,
  // its ends written as the rows' figures are (to their step, inward, so a row never offers what the limit refuses).
  const [acrossLeast, acrossMost] = onSteps(shiftSpan(value, props.ratio, 'x'), value.x, SHIFT_STEP);
  const [downLeast, downMost] = onSteps(shiftSpan(value, props.ratio, 'y'), value.y, SHIFT_STEP);
  const wholeSpecs = useMemo<NumberSpec[]>(
    () => [
      { field: 'zoom', label: words.zoom, step: 0.01, min: LIMITS.zoom[0], max: LIMITS.zoom[1], look: 'track', resetValue: 1 },
      { field: 'x', label: words.shiftAcross, step: SHIFT_STEP, min: acrossLeast, max: acrossMost, resetValue: 0 },
      { field: 'y', label: words.shiftDown, step: SHIFT_STEP, min: downLeast, max: downMost, resetValue: 0 },
      { field: 'turn', label: words.turn, step: 1, min: -180, max: 180, unit: '°', resetValue: 0 },
      { field: 'edge', label: words.edge, step: 0.1, min: LIMITS.edge[0], max: LIMITS.edge[1], look: 'track', resetValue: 2 },
    ],
    [words, acrossLeast, acrossMost, downLeast, downMost],
  );
  const aspectSpec = useMemo<NumberSpec>(() => ({ field: 'aspect', label: words.shape, step: 0.01, min: LIMITS.aspect[0], max: LIMITS.aspect[1], resetValue: props.ratio }), [words, props.ratio]);
  const onLight = chosen.length > 0;
  const latestSpecs = useLatest({ onLight, lightSpecs, wholeSpecs, aspectSpec, open });

  /** What a number of the panel reads now: the chosen lights' (the first's when they differ), or the whole's. */
  const numberOf = (v: LightsValue, spec: NumberSpec, inLight: boolean, list: readonly string[]): { n: number; mixed: boolean } => {
    if (!inLight) return { n: v[spec.field as 'zoom'] as number, mixed: false };
    const values = list.map((id) => (lightOf(v, id)?.[spec.field as 'x'] as number | undefined) ?? 0);
    return { n: values[0] ?? 0, mixed: values.some((x) => x !== values[0]) };
  };

  // The numbers of the light in hand follow a gesture by style, as each Value writes itself while it is dragged.
  useEffect(
    () =>
      store.subscribe(() => {
        const now = store.read().value;
        const root = box.current;
        if (!root) return;
        const locale = root.ownerDocument.documentElement.lang || 'en';
        const { onLight: inLight, lightSpecs: ls, wholeSpecs: ws, aspectSpec: as, open: folded } = latestSpecs.current;
        const specs = inLight ? ls : [...ws, ...(folded ? [as] : [])];
        for (const spec of specs) {
          const { n, mixed } = numberOf(now, spec, inLight, latest.current.ids);
          if (!mixed) writeNumber(root.querySelector(`[data-lights-number="${spec.field}"]`), n, spec, messages.units, locale);
        }
      }),
    [store, messages.units],
  );

  const acts = useMemo(
    () => ({
      set(spec: NumberSpec, n: number, gesture: string, done: boolean): unknown {
        const { ids: list, what: w } = latest.current;
        const inLight = latestSpecs.current.onLight;
        const s = control.session();
        const now = control.now();
        // The whole's limits read from where the gesture began, so a shift past its limit there may be brought back.
        const next = inLight ? changeLights(now, list, (l) => ({ ...l, [spec.field]: n })) : wholeInLimits({ ...now, [spec.field]: n }, latest.current.ratio, s && s.gesture === gesture ? s.from : now);
        if (done && s?.gesture !== gesture) return control.apply(next, spec.label, w, 'set');
        control.input(next, gesture, spec.label, w);
        return done ? control.commit(gesture) : undefined;
      },
      cancel(gesture: string): void {
        control.cancel(gesture);
      },
    }),
    [control, latest, latestSpecs],
  );

  const row = (spec: NumberSpec, inLight: boolean): ReactNode => {
    const path = inLight ? (chosen.length === 1 ? `lights:${chosen[0]!.id}:${spec.field}` : '') : spec.field;
    const { n, mixed } = numberOf(value, spec, inLight, ids);
    return h(NumberRow, {
      key: spec.field,
      spec,
      value: n,
      mixed,
      keyed: keyed && path ? keyed(path) : undefined,
      onKey: onKey && path ? () => onKey(path) : undefined,
      acts,
    });
  };

  const swatchRow = (label: string, id: string, colour: string) =>
    h(ValueRow.Custom, {
      key: `colour:${id}`,
      label,
      children: h(
        'span',
        { className: 'pu-lights__colour' },
        h('span', { className: 'pu-lights__swatch', style: { background: colour }, 'aria-hidden': true }),
        h('span', { className: 'pu-lights__hex' }, colour),
        props.renderColour ? props.renderColour(id, colour) : null,
      ),
    });

  const rows: ReactNode[] = onLight
    ? [...lightSpecs.map((spec) => row(spec, true)), value.reading === 'paint' && chosen.length === 1 ? swatchRow(words.colour, chosen[0]!.id, colourOfLight(value, chosen[0]!)) : null]
    : [
        ...wholeSpecs.map((spec) => row(spec, false)),
        // The ground is the colour under the lights read as paint: through a sequence it means nothing, and is hidden.
        value.reading === 'paint' ? swatchRow(words.ground, 'ground', hexOfColour(value.ground, 'ground')) : null,
        h(
          'button',
          { key: 'advanced', type: 'button', className: 'pu-lights__fold', ...pressKeys, 'aria-expanded': open, onClick: () => setOpen((o) => !o) },
          h('span', { className: 'pu-lights__fold-mark', 'aria-hidden': true }),
          words.advanced,
        ),
        open ? row(aspectSpec, false) : null,
        props.extra ? h(Fragment, { key: 'extra' }, props.extra) : null,
      ];
  return h('div', { ref: box, className: 'pu-lights__numbers', role: 'group', 'aria-labelledby': headId }, h('div', { className: 'pu-lights__numbers-head', id: headId }, what), rows);
}

// ------------------------------------------------------------------------------------------------- the reading

/** The reading's two halves: drawn again only when the reading changes. */
const Reading = memo(function Reading(props: { value: LightsValue['reading']; words: PictureMessages; onChange: { readonly current: (next: LightsValue['reading']) => void } }): JSX.Element {
  const options = ['sequence', 'paint'] as const;
  const refs = useRef(new Map<string, HTMLButtonElement>());
  return h(
    'div',
    { className: 'pu-lights__reading', role: 'radiogroup', 'aria-label': props.words.reading },
    options.map((option) =>
      h(
        'button',
        {
          key: option,
          ref: (el: HTMLButtonElement | null) => void (el ? refs.current.set(option, el) : refs.current.delete(option)),
          type: 'button',
          role: 'radio',
          className: 'pu-lights__segment',
          'aria-checked': props.value === option,
          tabIndex: props.value === option ? 0 : -1,
          onClick: () => props.value !== option && props.onChange.current(option),
          onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return keepPressKeys(event);
            event.preventDefault();
            const next = option === 'sequence' ? 'paint' : 'sequence';
            props.onChange.current(next);
            refs.current.get(next)?.focus();
          },
          onKeyUp: keepPressKeys,
        },
        option === 'sequence' ? props.words.sequence : props.words.paint,
      ),
    ),
  );
});

// --------------------------------------------------------------------------------------------------- the tools

type ToolsProps = {
  words: PictureMessages;
  acts: { readonly current: { add(): void; duplicate(): void; remove(): void; mirror(): void; spread(): void; bend(): void } };
  adding: boolean | string;
  copying: boolean | string;
  deleting: boolean | string;
  mirroring: boolean | string;
  mirrorAll: boolean;
  spreading: boolean | string;
  bend: boolean;
  actions: ReactNode;
};

/** The tools: drawn again only when one of them turns on or off, never for a move. */
const Tools = memo(function Tools(props: ToolsProps): JSX.Element {
  const { words, acts } = props;
  return h(
    'div',
    { className: 'pu-lights__tools', role: 'toolbar', 'aria-label': words.lights },
    h(IconButton, { icon: PlusIcon, label: words.addLight, disabled: props.adding, onClick: () => acts.current.add() }),
    h(IconButton, { icon: CopyIcon, label: words.duplicate, keys: '⌘ D', disabled: props.copying, onClick: () => acts.current.duplicate() }),
    h(IconButton, { icon: TrashIcon, label: words.delete, keys: '⌫', tone: 'danger', disabled: props.deleting, onClick: () => acts.current.remove() }),
    h('span', { className: 'pu-lights__divider', role: 'separator', 'aria-orientation': 'vertical' }),
    h(IconButton, { icon: SplitIcon, label: props.mirrorAll ? words.mirrorAll : words.mirror, disabled: props.mirroring, onClick: () => acts.current.mirror() }),
    h(IconButton, { icon: DistributeHorizontalIcon, label: words.spread, disabled: props.spreading, onClick: () => acts.current.spread() }),
    h(IconButton, { icon: CurveIcon, label: words.bendHandles, pressed: props.bend, onClick: () => acts.current.bend() }),
    props.actions ? h('span', { className: 'pu-lights__divider', role: 'separator', 'aria-orientation': 'vertical' }) : null,
    props.actions ?? null,
  );
});

// ------------------------------------------------------------------------------------------------- the control

export function Lights(props: LightsProps): JSX.Element {
  const words = usePictureMessages();
  const { value: given, ratio = 16 / 9, max = 16, locked = [], loading = false } = props;
  const root = useRef<HTMLDivElement | null>(null);
  const [store] = useState(() => createLive(given));
  const session = useRef<Session | null>(null);
  // A commit sent while the application is silent: drawn at rest, and the next gesture begins from it, until the
  // application gives anything new (commit-hold.ts). Read with every value given.
  const kept = useCommitHold<LightsValue>(() => root.current?.ownerDocument.defaultView, sameValue);
  const rest = kept.read(given);
  /** Gestures cancelled from outside: what they still send is not heard. */
  const dead = useRef(new Set<string>());
  const [, redraw] = useState(0);
  const [own, setOwn] = useState<readonly string[]>(() => props.defaultSelected ?? []);
  const [bend, setBend] = useState(false);
  // The scope's handle measures, read when the control is drawn into it and again when its box changes.
  const [measures, setMeasures] = useState({ away: KNOB_AWAY, near: NEAR });
  // Read again whenever the scope turns to or from touch (a density set on a region, or the pointer).
  const touch = useTouchScope(() => root.current);
  useBrowserLayoutEffect(() => {
    const el = root.current;
    const win = el?.ownerDocument.defaultView;
    if (!el || !win) return;
    const read = (): void => {
      const style = win.getComputedStyle(el);
      const away = pxOf(style.getPropertyValue('--pu-handle-knob-away'), KNOB_AWAY);
      const near = pxOf(style.getPropertyValue('--pu-handle-near'), NEAR);
      setMeasures((m) => (m.away === away && m.near === near ? m : { away, near }));
    };
    read();
    const Observer = win.ResizeObserver;
    if (!Observer) return;
    const watch = new Observer(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, [touch]);

  const shown = session.current?.value ?? rest;
  const ids = new Set(shown.lights.map((l) => l.id));
  const chosen = (props.selected ?? own).filter((id) => ids.has(id));
  const stage = session.current?.stage ?? stageOf(shown, ratio, ratio);
  const latest = useLatest({ props, chosen, stage, words, ratio, locked });

  const control = useMemo<Control>(() => {
    const now = (): LightsValue => session.current?.value ?? store.read().value;
    const say = (label: string, what: string): void => announce(what ? latest.current.words.didTo(label, what) : label, root.current?.ownerDocument);
    const end = (): void => {
      session.current = null;
      redraw((n) => n + 1);
    };
    const c: Control = {
      now,
      session: () => session.current,
      stage: () => session.current?.stage ?? latest.current.stage,
      chosen: () => latest.current.chosen,
      free: (list) => list.filter((id) => !latest.current.locked.includes(id)),
      input(next, gesture, label, what) {
        if (dead.current.has(gesture)) return;
        let s = session.current;
        let ended: LightsValue | undefined;
        if (s && s.gesture !== gesture) {
          ended = s.value;
          // A new gesture while another is live: the old one ends first, as its own commit.
          c.commit(s.gesture);
          s = null;
        }
        if (!s) {
          const from = store.read().value;
          const seen = kept.read(latest.current.props.value);
          s = session.current = { gesture, from, back: kept.start(from), value: from, label, what, stage: latest.current.stage, seen, moving: new Set(), answering: false, sentAt: new Map(), behind: kept.behind() };
          if (ended) s.ended = ended;
        }
        for (const path of changedPaths(s.from, next)) {
          s.moving.add(path);
          const sent = s.sentAt.get(path) ?? new Set<unknown>();
          sent.add(valueAt(next, path));
          s.sentAt.set(path, sent);
        }
        s.answering = true;
        s.value = next;
        s.label = label;
        s.what = what;
        store.write(next, true);
        latest.current.props.onInput(next, gesture);
      },
      commit(gesture) {
        const s = session.current;
        if (!s || s.gesture !== gesture) return undefined;
        store.write(s.value, false);
        end();
        // A gesture that came back where it began commits nothing: it is told as a cancel (one commit or one cancel).
        if (sameValue(s.value, s.from)) {
          latest.current.props.onCancel?.(s.back(), gesture);
          return undefined;
        }
        kept.keep({ value: s.value, from: s.from });
        const answer: unknown = latest.current.props.onCommit({ value: s.value, from: s.from, gesture, label: s.label });
        kept.answer(answer);
        // What the application refused has not moved: a gesture that ended this one begins where it began.
        if (answer === false) store.write(s.from, false);
        say(s.label, s.what);
        return answer;
      },
      cancel(gesture, to) {
        const s = session.current;
        if (!s || s.gesture !== gesture) return;
        const back = to ?? s.back();
        store.write(back, false);
        end();
        latest.current.props.onCancel?.(back, gesture);
      },
      apply(next, label, what, kind = 'set') {
        // Nothing to change (a line or a switch naming the state it is already in, a tool with nothing to do): nothing
        // is committed, and a gesture going on goes on.
        if (!next || sameValue(next, now())) return undefined;
        if (session.current) c.commit(session.current.gesture);
        const from = now();
        const gesture = nextGesture(kind);
        store.write(next, false);
        kept.keep({ value: next, from });
        const answer: unknown = latest.current.props.onCommit({ value: next, from, gesture, label });
        kept.answer(answer);
        if (answer === false) store.write(from, false);
        say(label, what);
        redraw((n) => n + 1);
        return answer;
      },
      choose(next) {
        const { props: p, chosen: was } = latest.current;
        if (sameLists(next, was)) return;
        if (p.selected === undefined) setOwn(next);
        p.onSelect?.([...next]);
        if (next.length > 1) announce(latest.current.words.lightsChosen(next.length), root.current?.ownerDocument);
      },
    };
    return c;
  }, [store, latest, kept]);

  // At rest the copy is the value given (or a commit of ours not applied yet: `rest`). During a gesture, a value given is read by its content: the same as the last
  // one seen (a copy, a parent drawing again), it is nothing; changed only where the gesture changes things, it is the
  // consumer's answer (echoed, copied, rounded); changed anywhere else, it came from outside (an undo, a key at the
  // playhead, another person): the gesture is cancelled and that value is drawn.
  const toldAnswer = useRef(false);
  useBrowserLayoutEffect(() => {
    const s = session.current;
    if (!s) {
      store.write(rest, false);
      return;
    }
    if (given === s.seen) return;
    // The application still silent about a commit held as this gesture began (it gives what it gave then): nothing new.
    // Its commit applied now, or anything else, is read below from what the gesture began from.
    // The gesture this one ended, its commit applied by the consumer only now: it catches up, and nothing else.
    if (s.ended && changedPaths(s.ended, given).every((path) => s.moving.has(path))) {
      s.seen = given;
      s.ended = undefined;
      return;
    }
    if (s.behind.some((v) => sameValue(v, given))) return;
    const changed = changedPaths(s.seen, given);
    const p = pinch.current;
    if (changed.every((path) => s.moving.has(path))) {
      // An answer: anything given while an input waits for one, or a copy of what was sent, however late it comes.
      const answer = s.answering || changed.every((path) => s.sentAt.get(path)?.has(valueAt(given, path)));
      s.seen = given;
      s.answering = false;
      if (!answer) {
        // The consumer's own change to what is in hand (an undo of the light being dragged): the gesture goes on from
        // it, and it is the commit's from, so the commit follows the history that made it.
        s.from = given;
        s.value = given;
        if (p) {
          p.next = null;
          p.base = given;
          p.raw = null;
        }
        store.write(given, true);
      }
      return;
    }
    if (s.answering) tellAnswer(toldAnswer, given, changed.filter((path) => !s.moving.has(path)));
    dead.current.add(s.gesture);
    // A pinch stays cancelled until it ends (its fingers lift, or its wheel rests): none of it is applied after.
    if (p?.frame) root.current?.ownerDocument.defaultView?.cancelAnimationFrame(p.frame);
    if (p) {
      p.frame = 0;
      p.next = null;
    }
    // What the gesture itself changed is put back as it was before it: only the change from outside stays.
    const ours = [...s.moving].filter((path) => {
      const now = valueAt(given, path);
      return now !== valueAt(s.from, path) && (s.sentAt.get(path)?.has(now) || now === valueAt(s.seen, path));
    });
    control.cancel(s.gesture, putBack(given, s.from, ours));
  });

  // The pinch, ⌘ with the wheel and two fingers act on the whole, gathered into one input a frame; one commit when
  // they end (180 ms after a wheel's last event, or as the fingers lift). It is named by what it changed from where it
  // began: Zoom if the zoom moved (a pinch that also travels is still a zoom: the size of everything changed, and the
  // corner names a change of size the same way), else Shift (two fingers moved together, or a zoom that came back
  // where it began and left only the shift its limit pulled).
  // Its zoom and shift are kept as asked from where it began (`raw`, the zoom held to its range) and limited once, from
  // there, at each event, as the corner limits its zoom: out and back in to the same zoom gives back the shift the
  // limit pulled in on the way. A pan never runs past the limit: what it asks beyond it is let go at once, so a pan
  // back moves at once too.
  type Asked = { zoom: number; x: number; y: number };
  const pinch = useRef<{ gesture: string; next: LightsValue | null; frame: number; base: LightsValue | null; raw: Asked | null } | null>(null);
  const flush = (): void => {
    const p = pinch.current;
    if (!p) return;
    if (p.frame) root.current?.ownerDocument.defaultView?.cancelAnimationFrame(p.frame);
    p.frame = 0;
    const s = control.session();
    const from = s && s.gesture === p.gesture ? s.from : p.base;
    if (p.next) control.input(p.next, p.gesture, from && p.next.zoom !== from.zoom ? words.zoom : words.shift, '');
    p.next = null;
  };
  const gather = (change: (asked: Asked) => Asked, panned: boolean): void => {
    const p = (pinch.current ??= { gesture: nextGesture('pad'), next: null, frame: 0, base: null, raw: null });
    if (dead.current.has(p.gesture)) return;
    const base = (p.base ??= control.now());
    const held = (a: Asked): LightsValue => wholeInLimits({ ...base, ...a }, ratio, base);
    const was = p.raw ?? { zoom: base.zoom, x: base.x, y: base.y };
    const asked = change(was);
    const next = held(asked);
    if (panned) {
      // What the pan asks past the limit is let go; what the zoom's limit pulled in before stays owed.
      const before = held(was);
      asked.x = next.x + (was.x - before.x);
      asked.y = next.y + (was.y - before.y);
    }
    p.raw = asked;
    p.next = next;
    const win = root.current?.ownerDocument.defaultView;
    if (!p.frame && win) p.frame = win.requestAnimationFrame(flush);
  };
  const takeView = {
    zoom: (factor: number) => gather((a) => ({ ...a, zoom: Math.min(LIMITS.zoom[1], Math.max(LIMITS.zoom[0], a.zoom * factor)) }), false),
    pan: (dx: number, dy: number) =>
      gather((a) => {
        const st = control.stage();
        return { ...a, x: a.x + (dx * (st.right - st.left)) / ratio, y: a.y + dy * (st.bottom - st.top) };
      }, true),
    end: () => {
      flush();
      const p = pinch.current;
      pinch.current = null;
      if (p) control.commit(p.gesture);
    },
  };

  // Unmounted in the middle of a gesture: it is cancelled, and nothing waits for a frame.
  useEffect(
    () => () => {
      const p = pinch.current;
      if (p?.frame) root.current?.ownerDocument.defaultView?.cancelAnimationFrame(p.frame);
      pinch.current = null;
      const s = session.current;
      session.current = null;
      if (s) latest.current.props.onCancel?.(s.from, s.gesture);
    },
    [],
  );

  const makeId = (): string => props.newId?.() ?? fallbackId();
  // Every tool, line and key reads the value drawn now when it runs, never one captured when it was drawn: a value
  // changed from outside since (an undo, another person) is the one it changes.
  const full = shown.lights.length >= max;
  const targets = (id?: string): readonly string[] => {
    const now = control.chosen();
    return id && !now.includes(id) ? [id] : now;
  };
  const whatOf = (v: LightsValue, list: readonly string[]): string => (list.length === 1 ? nameOf(v, list[0]!, words) : words.lightsCount(list.length));
  const allIds = shown.lights.map((l) => l.id);
  const idsNow = (): string[] => control.now().lights.map((l) => l.id);

  const add = (at: Place): void => {
    const v = control.now();
    if (v.lights.length >= max) {
      announce(words.atMost(max), root.current?.ownerDocument);
      return;
    }
    const id = makeId();
    const next = addLight(v, at, id);
    control.apply(next, words.addLight, nameOf(next, id, words), 'set');
    control.choose([id]);
  };
  const duplicate = (list: readonly string[]): void => {
    const v = control.now();
    const free = control.free(list);
    if (!free.length) return;
    if (v.lights.length + free.length > max) {
      announce(words.atMost(max), root.current?.ownerDocument);
      return;
    }
    const made = duplicateLights(v, free, makeId);
    control.apply(made.value, words.duplicate, whatOf(v, free), 'set');
    control.choose(made.ids);
  };
  const remove = (list: readonly string[]): void => {
    const v = control.now();
    const free = control.free(list);
    const next = deleteLights(v, free);
    if (!next) return;
    control.apply(next, words.delete, whatOf(v, free), 'set');
    control.choose(control.chosen().filter((id) => !free.includes(id)));
  };
  const mirror = (list: readonly string[]): void => {
    const v = control.now();
    const free = control.free(list.length ? list : idsNow());
    if (free.length) control.apply(mirrorLights(v, free), list.length ? words.mirror : words.mirrorAll, list.length ? whatOf(v, free) : '', 'set');
  };
  const spread = (list: readonly string[]): void => {
    const v = control.now();
    control.apply(spreadLights(v, control.free(list.length ? list : idsNow())), words.spread, list.length ? whatOf(v, list) : '', 'set');
  };
  /** A light switched on or off, as a line says: already so, nothing is committed (apply commits no change). */
  const setOn = (id: string, on: boolean): void => {
    const v = control.now();
    control.apply(switchLight(v, id, on), on ? words.switchOn : words.switchOff, nameOf(v, id, words), 'menu');
  };
  /** A light locked or unlocked, as a line says: already so, the consumer is not told. */
  const setLock = (id: string, locked: boolean): void => {
    if (latest.current.locked.includes(id) !== locked) latest.current.props.onLock?.(id, locked);
  };
  const middle = (): Place => {
    const v = control.now();
    const m = { x: v.aspect / 2, y: 0.5 };
    const taken = v.lights.filter((l) => Math.abs(l.x - m.x) < 1e-3 && Math.abs(l.y - m.y) < 1e-3).length;
    return { x: m.x + taken * 0.06, y: m.y + taken * 0.06 };
  };
  const lockedReason = (list: readonly string[]): string | false => (list.length > 0 && control.free(list).length === 0 ? words.locked : false);
  // What a line runs: the newest of these, whenever it is chosen.
  const acting = useLatest({ duplicate, remove, mirror, setOn, setLock, add });

  /** A light's menu, built as it opens from the value drawn then; each line runs on the value drawn when it is chosen,
   *  and a line that names a state ("Switch off", "Lock") sets that state, whatever happened while the menu was open. */
  const lightMenu = (id: string): MenuEntry[] => {
    const v = control.now();
    const list = targets(id);
    const light = lightOf(v, id);
    const isLocked = latest.current.locked.includes(id);
    const switchOn = light?.on === false;
    const held = lockedReason(list);
    const lines: MenuEntry[] = [
      { id: 'duplicate', label: words.duplicate, keys: '⌘ D', disabled: held || (v.lights.length >= max ? words.atMost(max) : false), onSelect: () => acting.current.duplicate(list) },
      { id: 'mirror', label: words.mirror, disabled: held, onSelect: () => acting.current.mirror(list) },
      { id: 'on', label: switchOn ? words.switchOn : words.switchOff, onSelect: () => acting.current.setOn(id, switchOn) },
    ];
    if (props.onLock) lines.push({ id: 'lock', label: isLocked ? words.unlock : words.lock, onSelect: () => acting.current.setLock(id, !isLocked) });
    lines.push({ type: 'separator' }, { id: 'delete', label: words.delete, keys: '⌫', danger: true, disabled: held || (v.lights.length - control.free(list).length < 1 ? words.lastLight : false), onSelect: () => acting.current.remove(list) });
    return lines;
  };
  const pictureMenu = (at: Place): MenuEntry[] => [
    { id: 'add', label: words.addLightHere, disabled: control.now().lights.length >= max ? words.atMost(max) : false, onSelect: () => acting.current.add(at) },
    { id: 'all', label: words.chooseEvery, keys: '⌘ A', onSelect: () => control.choose(idsNow()) },
    { id: 'mirror-all', label: words.mirrorAll, onSelect: () => acting.current.mirror([]) },
  ];

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const target = event.target as Element;
    if (!root.current?.contains(target) || isTyping(target) || target.closest('[role="menu"]')) return;
    const is = askKeys(event.nativeEvent, target.ownerDocument);
    const lightId = target.getAttribute('data-light');
    if (is('⌘ A')) {
      event.preventDefault();
      control.choose(idsNow());
    } else if (is('⌘ D')) {
      event.preventDefault();
      duplicate(targets(lightId ?? undefined));
    } else if (isDeleteKey(event) && !event.defaultPrevented) {
      const list = targets(lightId ?? undefined);
      if (!list.length) return;
      event.preventDefault();
      remove(list);
    } else if (event.key === 'Escape' && chosen.length) {
      // Esc during a drag is the drag's (it never reaches here); otherwise: choose none.
      control.choose([]);
    }
  };

  const readingChange = useLatest((reading: LightsValue['reading']) => {
    const v = control.now();
    if (v.reading !== reading) control.apply({ ...v, reading }, reading === 'paint' ? words.paint : words.sequence, '', 'set');
  });
  const chosenHeld = lockedReason(chosen);
  const toolActs = useLatest({ add: () => add(middle()), duplicate: () => duplicate(chosen), remove: () => remove(chosen), mirror: () => mirror(chosen), spread: () => spread(chosen), bend: () => setBend((b) => !b) });
  const tools = h(Tools, {
    words,
    acts: toolActs,
    adding: full ? words.atMost(max) : false,
    copying: chosen.length === 0 ? true : chosenHeld || full,
    deleting: chosen.length === 0 ? true : chosenHeld || (shown.lights.length - control.free(chosen).length < 1 ? words.lastLight : false),
    mirroring: chosenHeld,
    mirrorAll: chosen.length === 0,
    spreading: control.free(chosen.length ? chosen : allIds).length < 3 ? words.spreadNeeds : false,
    bend,
    actions: props.actions,
  });

  const frame = h(FrameBase, {
    title: props.label ?? words.lights,
    bare: true,
    ratio,
    loading,
    menu: false,
    takeView,
    onPicture: (at, how, mods) => {
      if (how === 'double') add(fromStage(shown, ratio, latest.current.stage, at));
      else if (!mods.shift) control.choose([]);
    },
    picture: h(Picture, { value: shown, ratio, stage, store, draw: props.picture }),
    children: h(Overlay, {
      scene: { value: shown, ratio, stage, chosen, locked, bend, away: measures.away, near: measures.near, words },
      control,
      store,
      menuOf: lightMenu,
      pictureMenu,
    }),
  });

  return h(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(root, props.ref),
      className: 'pu-lights',
      role: 'group',
      'aria-label': props.label ?? words.lights,
      'data-reading': shown.reading,
      'data-chosen-count': chosen.length,
      'data-bend': bend || undefined,
      'data-loading': loading || undefined,
      style: { '--pu-lights-ratio': String(ratio) } as Record<string, string>,
      ...ownEvents({ onKeyDown }),
    },
    h(
      'div',
      { className: 'pu-lights__layout' },
      h(
        'div',
        { className: 'pu-lights__stage' },
        h(
          'div',
          { className: 'pu-lights__head' },
          h('span', { className: 'pu-lights__title' }, props.label ?? words.lights),
          h(Reading, { value: shown.reading, words, onChange: readingChange }),
        ),
        tools,
        frame,
        h(Sequence, { value: shown, store, ratio, chosen, render: props.renderSequence }),
      ),
      h(
        'div',
        { className: 'pu-lights__side' },
        h(List, { value: shown, store, control, chosen, locked, onLock: props.onLock, words, menuOf: lightMenu }),
        h(Numbers, { value: shown, store, control, chosen, words, keyed: props.keyed, onKey: props.onKey, renderColour: props.renderColour, extra: props.extra, ratio }),
      ),
    ),
  );
}
