// What snaps to what: the one rule that says where a moment lands while something is dragged along time. Whatever is
// dragged (a key, a bar, a marker, an end of the work area, a cut, the playhead) asks here with where the pointer puts
// it and with the moments that stand near; the answer is where it lands, what holds it, and where the guide is drawn.
// Pure functions, apart from React and the page: the timeline's drags use them, and so can any lane drawn on a scale of
// its own (a film's scenes and the cuts between them).
import { onFrame } from './timeline-math.ts';

/**
 * What can hold a moment, the strongest first: of two just as near, the one that comes first here holds. A frame is
 * the last of them, and the only one that is always there: a moment nothing else holds lands on the nearest.
 */
export const SNAP_ORDER = ['playhead', 'marker', 'work-area', 'key', 'edge', 'cut', 'end', 'beat', 'frame'] as const;

/**
 * `work-area` is either end of the span that loops, `edge` a bar's start or end, `cut` the seam between two scenes,
 * `end` the start or the end of the whole length.
 */
export type SnapKind = (typeof SNAP_ORDER)[number];

/** A moment something may hold to. `id`: whose it is, so a thing never holds to itself nor to what it carries. */
export type SnapTarget = { kind: Exclude<SnapKind, 'frame'>; t: number; id?: string };

/** What is dragged. */
export type Dragged = 'key' | 'bar' | 'marker' | 'work-area' | 'cut' | 'playhead';

export type SnapRules = {
  /** Pixels a second as the lanes are drawn: near is measured in pixels, so it is the same to the hand at every zoom. */
  pps: number;
  fps: number;
  /** What is dragged. Left out, it may hold to anything. */
  what?: Dragged;
  /** The ids of what is dragged and of everything that moves with it. */
  moving?: ReadonlySet<string>;
  /** Snapping, as its button says. Default true. */
  on?: boolean;
  /** The keys held in the drag: ⌃ lets go of everything while it is held, ⇧ holds to the playhead alone. */
  keys?: { readonly ctrlKey?: boolean; readonly shiftKey?: boolean };
  /** How near, in pixels. Default SNAP_PX. */
  reach?: number;
};

export type Landing = {
  /** Where it lands: on what holds it, else on the nearest frame. */
  t: number;
  /** What holds it; `frame` when nothing but its frame does. */
  kind: SnapKind;
  /** Where the guide is drawn: through the moment that holds. Null on a plain frame, which shows none. */
  guide: number | null;
};

/** A drag holds to a moment no farther than this from it, in pixels. */
export const SNAP_PX = 6;
/** Two distances nearer than this to one another are the same distance: what float arithmetic leaves decides nothing. */
const SAME_PX = 1e-3;

/**
 * What a scrub holds to: the moments someone has marked and the beat; never the keys and the bars it runs over (`,`
 * and `.` go to those), nor the ends of the length, where it stops by itself.
 */
const SCRUB_HOLDS: readonly SnapKind[] = ['marker', 'work-area', 'cut', 'beat'];

/**
 * Where a moment lands. Of the targets within reach of `t` the nearest holds, whatever it is; of those just as near,
 * the strongest (SNAP_ORDER), and of two of one kind the one given first. What holds gives its own moment, exactly (a
 * bar let go on another's end touches it, whatever that end stands on), but for a beat: that is a moment of the music,
 * seldom a frame's, so what holds to it lands on the beat's own frame. With nothing in reach, ⌃ held or snapping off,
 * it lands on the nearest frame.
 */
export function snap(t: number, targets: Iterable<SnapTarget>, rules: SnapRules): Landing {
  const { pps, fps, what, moving, on = true, keys, reach = SNAP_PX } = rules;
  const plain: Landing = { t: onFrame(t, fps), kind: 'frame', guide: null };
  if (!on || keys?.ctrlKey) return plain;
  let held: SnapTarget | null = null;
  let near = Infinity;
  let rank = Infinity;
  for (const target of targets) {
    const px = Math.abs(target.t - t) * pps;
    // Out of reach, farther than what holds already, or no moment at all (NaN).
    if (!(px <= reach + SAME_PX) || px > near + SAME_PX) continue;
    if (target.id !== undefined && moving?.has(target.id)) continue;
    if (what === 'playhead' ? !SCRUB_HOLDS.includes(target.kind) : keys?.shiftKey && target.kind !== 'playhead') continue;
    const strength = SNAP_ORDER.indexOf(target.kind);
    if (px >= near - SAME_PX && strength >= rank) continue;
    held = target;
    near = px;
    rank = strength;
  }
  if (!held) return plain;
  const lands = held.kind === 'beat' ? onFrame(held.t, fps) : held.t;
  return { t: lands, kind: held.kind, guide: lands };
}
