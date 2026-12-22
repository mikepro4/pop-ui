// The shapes the time model reads and writes. Types only: nothing here runs.

/** The words every tool means, and `smooth`, which reads the keys beside its own. */
export type EaseWord = 'linear' | 'hold' | 'in' | 'out' | 'in-out' | 'smooth';

/**
 * An easing, in the one spelling a key stores. `parseEase` reads it; `spell` and `spellSpring` write it.
 *
 *   a word                              linear, hold, in, out, in-out, smooth
 *   cubic-bezier(x1, y1, x2, y2)        x1 and x2 from 0 to 1, y1 and y2 from -4 to 4
 *   spring(duration, bounce)            duration 0.05 to 10 seconds (when it has settled), bounce 0 to 0.9
 *   steps(n)                            n from 1 to 60: a jump at the end of each of n equal steps
 *   curve(x1, y1, x2, y2, x, y, ...)    cubic stretches through points of its own, six numbers a stretch
 *
 * Any other text cannot be followed: it is read as a straight line. `parseEase` also reads looser forms (spacing,
 * `.5`, CSS's `ease-in` or `steps(4, end)`) and returns them in the one spelling above, or null.
 */
export type Ease = EaseWord | (string & {});

/** What an easing is, for whatever draws it. Text that cannot be followed is `linear`. */
export type EaseKind = 'linear' | 'hold' | 'curve' | 'spring' | 'steps' | 'points' | 'smooth';

/** A key: its moment in seconds, its value, the easing its value ARRIVES with, and whether the speed carries through it. */
export type Key<V = number> = { id: string; t: number; v: V; ease: Ease; tie?: boolean };

/** One value over time. Keys may be in any order; they are read by time, two at one moment by id. */
export type Track<V = number> = { id: string; keys: readonly Key<V>[] };

/**
 * One key as a change leaves it. Applying a list sets each key to it; `deleted` takes the key away; an id the row does
 * not hold adds a key. A commit carries the same keys in `from` as they were (a key that was added appears there
 * deleted), so undo applies `from` and redo applies `value`.
 */
export type KeyMove = { row: string; key: string; t: number; v?: number; ease?: Ease; tie?: boolean; deleted?: true };

/** How far along at `p` (0 to 1) of the time between two keys; `span` is that time in seconds, read by springs only. */
export type Curve = (p: number, span?: number) => number;

/** The two handles of a cubic Bézier from (0, 0) to (1, 1): x1, y1, x2, y2. */
export type Bezier = readonly [number, number, number, number];

/** A spring as it is spelled: how long it takes to settle, in seconds, and how much it bounces (0 none, 0.9 a lot). */
export type Spring = { duration: number; bounce: number };

export type EaseGroup = 'basic' | 'arrive' | 'leave' | 'through' | 'past' | 'spring' | 'bounce' | 'steps';
export type EasePreset = { id: string; name: string; group: EaseGroup; ease: Ease };

/** What the timeline and the curve editor read. Pass your own to use another engine's mathematics. */
export interface TimeModel {
  valueAt(track: Track, t: number): number;
  easeAt(ease: Ease, p: number, span?: number): number;
  speedAt?(track: Track, t: number): number;
}

/** A moment that moves outside React: the timeline's playhead and the transport's clock read it. */
export type TimeClock = { now(): number; listen(draw: (t: number) => void): () => void };

/** A clock that plays. */
export type Player = TimeClock & {
  readonly playing: boolean;
  play(): void;
  pause(): void;
  seek(t: number): void;
  setRate(rate: number): void;
  setLoop(loop: boolean): void;
  /**
   * The span that goes round while loop is on, in place of the whole length: playing reaches `to` and goes on from
   * `from` (the other way when it plays backwards). Without loop it is only kept. null: the whole length again.
   */
  setRange(range: { from: number; to: number } | null): void;
  /**
   * Told when playing stops by itself (the end reached without loop) or by `pause()`, with where it rests, so whatever
   * shows "playing" and the time never stays behind the clock.
   */
  onStop(listener: (t: number, why: 'end' | 'pause') => void): () => void;
};
