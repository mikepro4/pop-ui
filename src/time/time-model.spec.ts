import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Time model',
  family: 'time',
  release: '0.0',
  entry: '/time',
  exports: [
    'TIME',
    'EaseWord',
    'Ease',
    'EaseKind',
    'Key',
    'Track',
    'KeyMove',
    'Curve',
    'Bezier',
    'Spring',
    'EaseGroup',
    'EasePreset',
    'SAME_MOMENT',
    'EASE_GROUPS',
    'PRESETS',
    'parseEase',
    'kindOf',
    'curveFor',
    'easeAt',
    'bezier',
    'bezierOf',
    'spell',
    'springOf',
    'spellSpring',
    'feel',
    'feelOf',
    'stronger',
    'toCSS',
    'valueAt',
    'speedAt',
    'heldAt',
    'keysNear',
    'applyMoves',
    'mixColour',
    'TimeModel',
    'TimeClock',
    'Player',
    'createClock',
    'commitMoves',
  ],
  purpose: 'The mathematics every part of time reads: keys on tracks, every kind of easing in one stored spelling, the value and the speed at a moment, springs, steps, curves through points of their own, the 58 standard presets, OKLab colour mixing, the change format of keys and a small clock. No React, no dependencies, no content: the same in a page, a worker and Node.',
  anatomy: [
    { part: 'Easing kinds', measure: 'linear, hold, a curve (in, out, in-out and cubic-bezier), spring, steps, points (curve(…)) and smooth: seven kinds, one string each' },
    { part: 'Keys and tracks', measure: 'A key is { id, t, v, ease, tie }; t in seconds, written to a millionth by applyMoves; ease is the easing the value arrives at the key with' },
    { part: 'Reading', measure: 'valueAt, speedAt, heldAt and keysNear read a track at a moment; curveFor compiles a spelling once and keeps it in a map of at most 4,096 spellings, the oldest out first' },
    { part: 'Change format', measure: 'KeyMove: one key as a change leaves it; applyMoves applies a list to tracks, so undo and redo are the same function given from or value' },
    { part: 'Presets', measure: '58 in 8 groups: basic 5, arrive 10, leave 8, through 10, past 7, spring 9, bounce 5, steps 4' },
    { part: 'Clock', measure: 'createClock: a player of requestAnimationFrame that the timeline reads without React (TimeClock)' },
    { part: 'Interface', measure: 'None: mathematics. The parts that draw it are the rest of this family' },
  ],
  api: `/** The model the editors read by default. Pass your own to read keys by another engine's mathematics. */
export const TIME: TimeModel;

/** The words every tool means, and \`smooth\`, which reads the keys beside its own. */
export type EaseWord = 'linear' | 'hold' | 'in' | 'out' | 'in-out' | 'smooth';

/**
 * An easing, in the one spelling a key stores. \`parseEase\` reads it; \`spell\` and \`spellSpring\` write it.
 *
 *   a word                              linear, hold, in, out, in-out, smooth
 *   cubic-bezier(x1, y1, x2, y2)        x1 and x2 from 0 to 1, y1 and y2 from -4 to 4
 *   spring(duration, bounce)            duration 0.05 to 10 seconds (when it has settled), bounce 0 to 0.9
 *   steps(n)                            n from 1 to 60: a jump at the end of each of n equal steps
 *   curve(x1, y1, x2, y2, x, y, ...)    cubic stretches through points of its own, six numbers a stretch
 *
 * Any other text cannot be followed: it is read as a straight line. \`parseEase\` also reads looser forms (spacing,
 * \`.5\`, CSS's \`ease-in\` or \`steps(4, end)\`) and returns them in the one spelling above, or null.
 */
export type Ease = EaseWord | (string & {});

/** What an easing is, for whatever draws it. Text that cannot be followed is \`linear\`. */
export type EaseKind = 'linear' | 'hold' | 'curve' | 'spring' | 'steps' | 'points' | 'smooth';

/** A key: its moment in seconds, its value, the easing its value ARRIVES with, and whether the speed carries through it. */
export type Key<V = number> = {
  id: string;
  t: number;
  v: V;
  ease: Ease;
  tie?: boolean;
};

/** One value over time. Keys may be in any order; they are read by time, two at one moment by id. */
export type Track<V = number> = {
  id: string;
  keys: readonly Key<V>[];
};

/**
 * One key as a change leaves it. Applying a list sets each key to it; \`deleted\` takes the key away; an id the row does
 * not hold adds a key. A commit carries the same keys in \`from\` as they were (a key that was added appears there
 * deleted), so undo applies \`from\` and redo applies \`value\`.
 */
export type KeyMove = {
  row: string;
  key: string;
  t: number;
  v?: number;
  ease?: Ease;
  tie?: boolean;
  deleted?: true;
};

/** How far along at \`p\` (0 to 1) of the time between two keys; \`span\` is that time in seconds, read by springs only. */
export type Curve = (p: number, span?: number) => number;

/** The two handles of a cubic Bézier from (0, 0) to (1, 1): x1, y1, x2, y2. */
export type Bezier = readonly [number, number, number, number];

/** A spring as it is spelled: how long it takes to settle, in seconds, and how much it bounces (0 none, 0.9 a lot). */
export type Spring = {
  duration: number;
  bounce: number;
};

export type EaseGroup = 'basic' | 'arrive' | 'leave' | 'through' | 'past' | 'spring' | 'bounce' | 'steps';

export type EasePreset = {
  id: string;
  name: string;
  group: EaseGroup;
  ease: Ease;
};

/** Two moments nearer than this, in seconds, are one: far less than a frame at 60 a second. */
export const SAME_MOMENT = 0.00001;

/** The eight groups, in their order. */
export const EASE_GROUPS: readonly {
  id: EaseGroup;
  name: string;
}[];

/** The 58 standard presets, group by group in EASE_GROUPS' order, gentlest first within each group. */
export const PRESETS: readonly EasePreset[];

/**
 * The easing in its one stored spelling, or null when it cannot be followed. It reads what people and stylesheets
 * write as well: any case and spacing, numbers like \`.5\`, CSS's \`ease\`, \`ease-in\`, \`ease-out\`, \`ease-in-out\` and
 * \`step-end\`, and \`steps(n, end)\`. A key should store what this returns: easeAt reads the stored spelling only.
 */
export function parseEase(text: string): Ease | null;

/** What an easing is. Text that cannot be followed is \`linear\`, since that is how it is read. */
export function kindOf(ease: Ease): EaseKind;

/**
 * The curve an easing names, compiled once per spelling and kept in a map of at most 4,096 spellings (the oldest leaves first). Every curve gives
 * exactly 0 at p ≤ 0 and exactly 1 at p ≥ 1. \`smooth\` read alone, and anything that cannot be followed, is the
 * straight line.
 */
export function curveFor(ease: Ease): Curve;

/** How far along at p of the time between two keys; \`span\` (the seconds between them) is read by a spring only. */
export function easeAt(ease: Ease, p: number, span?: number): number;

/**
 * A cubic-bezier as a function of time: 0 at p ≤ 0 and 1 at p ≥ 1 exactly, whatever its numbers. x1 and x2 are
 * expected within 0 and 1 (parseEase refuses others); outside it the answer is still a number, never a throw.
 */
export function bezier(x1: number, y1: number, x2: number, y2: number): (p: number) => number;

/** The two handles of a word or a cubic-bezier, or null. \`linear\` is the straight curve. */
export function bezierOf(ease: Ease): Bezier | null;

/** A curve in its one stored spelling: x brought within 0 and 1, y within ±4, four decimals, ", " between. */
export function spell(curve: Bezier): Ease;

/** Duration and bounce read from \`spring(…)\` text; null unless both are plain numbers inside the limits. */
export function springOf(ease: Ease): Spring | null;

/** A spring in its one stored spelling, its numbers brought within the limits and to four decimals. */
export function spellSpring(spring: Spring): Ease;

/** A curve from a feel. */
export function feel(balance: number, strength: number): Bezier;

/** The feel nearest a curve, to 0.001: a coarse grid first, then ever finer steps around the best. */
export function feelOf(curve: Bezier): {
  balance: number;
  strength: number;
};

/**
 * The next preset of its family (by 1) or the one before (by −1): the sine that arrives, the quad, the cubic and on. At a
 * family's end, and for a preset that has none, it stays. A cubic-bezier of one's own gains (or loses) 0.1 of strength,
 * keeping its balance, and the straight line gains it slow at both ends. Anything else is returned as it is.
 */
export function stronger(ease: Ease, by: 1 | -1): Ease;

/**
 * Copy as CSS: a word or cubic-bezier as CSS writes it (in, out and in-out as ease-in, ease-out and ease-in-out; hold
 * as steps(1, end)), steps(n) as steps(n, end), and a spring or a curve through points as linear() with the fewest
 * points that stay within 0.002 of it, read over \`seconds\` (a spring's own duration when not given). The point count
 * is capped at 64; a curve that would need more (a spring near the top bounce of 0.9, at any duration, or a curve
 * with dozens of hops) is fitted more loosely until 64 suffice, and may then be off by more than 0.002: up to about
 * 0.008 on springs of bounce 0.9, and more on a curve with dozens of hops, which 64 straight lines cannot follow.
 * \`smooth\` and anything that cannot be followed are linear.
 */
export function toCSS(ease: Ease, seconds?: number): string;

/** The value of a track at t. NaN when the track holds no key with a number. */
export function valueAt(track: Track, t: number): number;

/**
 * Units a second at t: the slope of valueAt. Exact for linear, hold and steps (0) and cubic-bezier; a central
 * difference of 0.0001 s for springs, curves through points, smooth runs and wherever a curve stands upright.
 */
export function speedAt(track: Track, t: number): number;

/** A value that steps (a choice, a word): the last key at or before t; before the first, the first. */
export function heldAt<V>(track: Track<V>, t: number): V | undefined;

/** The key at t (within SAME_MOMENT; of two there, the later), the last before it and the first after. */
export function keysNear<V>(track: Track<V>, t: number): {
  before: Key<V> | null;
  here: Key<V> | null;
  after: Key<V> | null;
};

/**
 * Applies a list of moves to tracks and returns new tracks; the given ones are not changed, and a track no move names
 * is returned as it was.
 *
 * Moves are applied in their order. Each sets its key to its time and to the fields it gives (the others stay as the
 * key had them), or takes the key away when \`deleted\`. An id the row does not hold adds a key: its easing is linear
 * unless the move gives one, and its value is the track's value at that moment (by \`model\`) unless the move gives one.
 * When neither gives a finite number (an add to a track with no value yet), that move is skipped: a key without a
 * value is never stored.
 *
 * Once every move is applied, a key whose final place is within SAME_MOMENT of a key of its row that no move names
 * takes that key's place. Keys come back sorted by time, then id.
 */
export function applyMoves<T extends Row>(tracks: readonly T[], moves: readonly KeyMove[], model?: Reader): T[];

/**
 * Two colours (#rrggbb or #rrggbbaa) mixed in OKLab at p from 0 to 1: a at p ≤ 0, b at p ≥ 1, exactly as written.
 * Alpha, where either has one, is mixed straight. Text that is not such a colour gives the other colour.
 */
export function mixColour(a: string, b: string, p: number): string;

/** What the timeline and the curve editor read. Pass your own to use another engine's mathematics. */
export interface TimeModel {
  valueAt(track: Track, t: number): number;
  easeAt(ease: Ease, p: number, span?: number): number;
  speedAt?(track: Track, t: number): number;
}

/** A moment that moves outside React: the timeline's playhead and the transport's clock read it. */
export type TimeClock = {
  now(): number;
  listen(draw: (t: number) => void): () => void;
};

/** A clock that plays. */
export type Player = TimeClock & {
  readonly playing: boolean;
  play(): void;
  pause(): void;
  seek(t: number): void;
  setRate(rate: number): void;
  setLoop(loop: boolean): void;
  /**
   * The span that goes round while loop is on, in place of the whole length: playing reaches \`to\` and goes on from
   * \`from\` (the other way when it plays backwards). Without loop it is only kept. null: the whole length again.
   */
  setRange(range: {
    from: number;
    to: number;
  } | null): void;
  /**
   * Told when playing stops by itself (the end reached without loop) or by \`pause()\`, with where it rests, so whatever
   * shows "playing" and the time never stays behind the clock.
   */
  onStop(listener: (t: number, why: 'end' | 'pause') => void): () => void;
};

/**
 * A player over \`length\` seconds. \`fps\` (default 60) is the frame a pause lands on (a value that is not a positive
 * finite number, such as Infinity, means no frames: a pause keeps the exact moment); \`loop\` starts again at 0 from the
 * end; \`range\` is the span that goes round in place of the whole length while it loops; \`rate\` is the speed (1 is real
 * time, negative plays backwards); \`at\` is where it starts.
 *
 * With a range, a run begun before it plays up to it and then round in it; one begun at its end or past it begins at
 * its start. Each time round takes whole spans off the run's own start, so a loop of any length never drifts from the
 * wall clock, however often it has gone round.
 *
 * listen() calls its function on every frame while playing, and once on each seek or pause. onStop() is told when
 * playing ends by itself (the end reached without loop) or by pause(), with where it rests.
 */
export function createClock(options: {
  length: number;
  fps?: number;
  loop?: boolean;
  range?: {
    from: number;
    to: number;
  } | null;
  rate?: number;
  at?: number;
}): Player;

/**
 * A change and its undo, from moves as an editor gives them. Both are written whole, so neither depends on the model
 * or on anything else at the time they are applied:
 *
 *   value  every key the moves touch as they leave it (an added key with the value and easing it was given), and
 *          every key they take away, the keys landed on included, as deleted;
 *   from   every one of those keys as it was (a key that was added, deleted), and every untouched key standing at one
 *          of their old moments, restated so that putting the keys back does not take its place.
 *
 * So applyMoves(tracks, value) and then applyMoves(that, from) gives back tracks deep-equal to the start, keys sorted;
 * and value applied again redoes the change. Deep-equal holds for keys stored the way applyMoves stores them: times to
 * a millionth, and \`tie\` present only when true (a key holding \`tie: false\`, or a time with more digits, comes back in
 * that stored form).
 */
export function commitMoves<T extends Row>(tracks: readonly T[], moves: readonly KeyMove[], model?: Reader): {
  value: KeyMove[];
  from: KeyMove[];
};

// Not exported: what the types above are made of.

type Row = {
  id: string;
  keys?: readonly Key[];
};

/** All applyMoves needs of a model: the value a track has at a moment, for a key added without one. */
type Reader = Pick<TimeModel, 'valueAt'>;`,
  example: `// A track, its value at one second, and the same track with its last key half a second later.
const rise: Track = {
  id: 'rise',
  keys: [
    { id: 'low', t: 0, v: 0, ease: 'linear' },
    { id: 'high', t: 2, v: 200, ease: 'out' },
  ],
};
const atOne = valueAt(rise, 1);
const [later] = applyMoves([rise], [{ row: 'rise', key: 'high', t: 2.5 }]);`,
  contract: [
    'Every easing gives exactly 0 at p ≤ 0 and exactly 1 at p ≥ 1, whatever its numbers, so a value lands on its key to the last bit.',
    'cubic-bezier is solved for its time by Newton’s method, at most eight steps, then by halving where that cannot go on, so its value is off by less than 1e-12 except where the curve stands upright; a curve through points solves each of its stretches the same way. The words are CSS’s: in (0.42, 0, 1, 1), out (0, 0, 0.58, 1), in-out (0.42, 0, 0.58, 1). hold gives 0 until p reaches 1.',
    'spring(duration, bounce): a damped spring whose damping ratio is 1 − bounce (bounce 0 never overshoots) and whose stiffness is the least that brings it within 0.001 of its place at its duration, from where it is carried to 1 exactly. Between keys closer than its duration it settles by the later key instead (it is squeezed to the key): the time read is p × span ÷ the smaller of duration and span. With no span it is drawn over its own duration.',
    'steps(n) gives floor(p × n) ÷ n inside the span: a jump at the end of each step, as CSS steps(n, end). n outside 1 to 60 cannot be followed.',
    'curve(…) is a run of cubic stretches from (0, 0) to (1, 1), each solved as a cubic-bezier inside its own x; two points at one x are a cut, drawn upright and never as a slope.',
    'smooth is read from the keys beside its own: spans in a row that arrive with it make one curve through their keys, which goes past none of them. Read alone (curveFor, easeAt, toCSS) it is the straight line.',
    'A track is read so: keys sorted by t, two at the same t by their ids, the later reached; a key counts as reached from SAME_MOMENT before it; before the first key, its value; after the last, its value; between a and b, a.v + (b.v − a.v) × easeAt(b.ease, (t − a.t) ÷ (b.t − a.t), b.t − a.t), smooth apart. An easing that cannot be followed, or none, is a straight line.',
    'tie is read by the editors only (a joined key: moving one handle moves its neighbour so the speed carries through); it never changes how a track is read, since the curves themselves carry it.',
    'speedAt is the slope of valueAt in units a second: exact for linear, hold (0), steps (0) and cubic-bezier; a central difference of 0.0001 s for springs, curves through points, smooth and wherever a curve stands upright.',
    'applyMoves sets each key named by a move to t and to the fields the move gives; a key landing within SAME_MOMENT of a key of its row that no move names takes its place; a new key takes ease linear unless the move gives one and v from the model when the move gives none; keys come back sorted. A move that gives only a time keeps the key’s value, easing and tie. An add that neither the move nor the track can give a finite value is skipped. Replacements are worked out from where the named keys finally stand, after the whole list. commitMoves(tracks, moves) returns { value, from }: value holds every touched key whole (an added key’s value and easing included, replaced keys as deleted), so redo never depends on the model passed later.',
    'stronger(ease, by) gives the next easing of its family, or the one before: those that arrive from the sine to the quad, the cubic and on to the expo and the fold; those that leave, and those slow at both ends, likewise; CSS’s ease to Emphasized; those that go past; the springs by their bounce; the steps by their count. At a family’s end, and for a preset that has none (a circle’s, a bounce, Hold), it stays. The straight line is made a gentle curve slow at both ends, and a cubic-bezier of your own gains or loses 0.1 of strength, keeping its balance.',
    'toCSS writes a word as CSS does (ease-in, ease-out, ease-in-out, linear; hold as steps(1, end)), a cubic-bezier as it is, steps(n) as steps(n, end), and a spring or a curve through points as linear() with the fewest points that stay within 0.002 of it over seconds (the spring’s duration when not given). It never writes more than 64 points: a very bouncy spring, or a curve with dozens of hops, is then followed less closely.',
    'createClock plays by requestAnimationFrame where there is one and by a 16 ms timer elsewhere; with loop on it goes round at length, or inside range when one is set; pause lands on the nearest frame of fps; listen calls its function on every frame while playing and once on each seek or pause. Nothing in it renders.',
    'Never: imports anything from outside itself; touches the document; changes the tracks it is given; throws on a spelling it cannot follow.',
    'A Player tells onStop listeners when playing stops by itself (the end reached without loop) or by pause(), with where it rests, so a Transport’s playing and a Timeline’s time never stay behind the clock.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None: mathematics. The parts that draw time bind the keys.' },
  ],
  pointer: [
    'None.',
  ],
  touch: [
    'No interface: the same model under every scope.',
  ],
  a11y: {
    role: 'None.',
    name: 'None.',
    says: 'Nothing. The parts that draw it say values with their units (Messages).',
    notes: [
      'Presets carry English names as data; a translation replaces them by preset id through messages.ease.easeNames, never by editing the model.',
    ],
  },
  tokens: [],
  doDont: [
    { do: 'Store the spelling (a string) on the key and read it with curveFor, which compiles each spelling once.', dont: 'Store a curve object or a function in a document: it cannot be sent, compared or diffed.' },
    { do: 'Pass your own TimeModel to the Timeline and the CurveEditor to use another engine’s mathematics.', dont: 'Fork the editors to change how a value is read.' },
    { do: 'Write a change of keys as KeyMove lists and keep the Commit: from undoes, value redoes.', dont: 'Write a second format for undo: the change and its undo are the same function.' },
  ],
  size: 7786,
};
