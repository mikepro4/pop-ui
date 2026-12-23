// What a spring pad draws, writes and stores, worked out from the time model alone (no React here): the picture of a
// spring in a box of pixels, the spring a pad stands on for any easing, and the easing its controls and its drag make
// of it. The curve, the marks, the moving dot and the numbers all come from the one spelling that is stored.
//
// Neither axis of the picture remembers anything. Across, it lasts as long as the keys are apart, or, with no key, as
// long as the spring takes to settle and a third of a second more; up, it holds the farthest the spring goes past its
// place. So a longer spring is a wider hill, a bouncier one a taller hill, and nothing jumps when a hand lets go.
import { feltOf, feltShare, springByFeel, springFacts } from '../time/felt.ts';
import { SPRING_BOUNCE, SPRING_DURATION, four, spellSpring, springOf } from '../time/spring.ts';
import type { Ease, Spring } from '../time/types.ts';
import { readerOf, traceEase, type Traced } from './ease-draw.ts';
import { FELT_STEP, STRENGTH_PX } from './ease-bend.ts';
import { roundTo } from './sums.ts';

/** The two controls: where they end, their step, and what a reset gives. */
export const FEELS = { min: 0.1, max: 2, step: 0.01, reset: 0.36 } as const;
export const BOUNCE = { min: SPRING_BOUNCE[0], max: SPRING_BOUNCE[1], step: 0.01, reset: 0.3 } as const;

export type Box = { w: number; h: number };

/** The picture's room inside its box, in pixels, and the box it is drawn at before it has been measured. */
export const ROOM = 14;
export const FIRST: Box = { w: 320, h: 150 };
/** With no key the picture goes on this many seconds after the spring has settled. */
const AFTER = 0.35;
/** The values the picture always holds under 0 and over 1, and the room kept over a farther hill for the words. */
const UNDER = 0.08;
const OVER = 0.2;
const CLEAR = 0.1;
/** The room a word beside a mark takes, in pixels: with less, it stands on the mark's other side. */
const WORD = 40;
/** The seconds the dot rests at the end before it runs again. */
const REST = 0.6;
/** Sideways, each this many pixels of a drag are one more step of the felt length (a tenth). */
const FELT_PX = 6;

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const px = (n: number): number => Math.round(n * 100) / 100;

/** The seconds between the keys, when what was given is one: above 0 and a number. */
export const keyOf = (span: number | undefined): number | null => (span !== undefined && span > 0 && Number.isFinite(span) ? span : null);

/** Whether a key comes before the spring has settled, counted in the four decimals a spring is stored with. */
export const isSqueezed = (spring: Spring, key: number | null): boolean => key !== null && spring.duration > four(key);

// ------------------------------------------------------------------------------------------------- the picture

type Attributes = Record<string, string | number>;
/** Every element of the picture by name, with the attributes it is written with, by React and by a drag alike. */
export type Marks = Record<'zero' | 'one' | 'curve' | 'feels' | 'settles' | 'feelsWord' | 'settlesWord', Attributes>;

export type Picture = {
  marks: Marks;
  points: Traced['points'];
  /** How long the picture lasts, in seconds. */
  seconds: number;
  squeezed: boolean;
};

/** A word beside an upright mark: after it, or before it where there is no room after it. */
const word = (x: number, y: number, before: boolean): Attributes => ({ x: px(before ? x - 4 : x + 4), y: px(y), 'data-side': before ? 'before' : 'after' });

/** The picture of a spring in a box, up to the key it arrives at when there is one. */
export function pictureOf(spring: Spring, key: number | null, box: Box): Picture {
  const squeezed = isSqueezed(spring, key);
  const seconds = key ?? spring.duration + AFTER;
  const right = Math.max(ROOM + 1, box.w - ROOM);
  const bottom = Math.max(ROOM + 1, box.h - ROOM);
  const high = 1 + Math.max(OVER, springFacts(spring.bounce).past + CLEAR);
  const x = (s: number): number => ROOM + (Math.min(s, seconds) / seconds) * (right - ROOM);
  const y = (v: number): number => bottom - ((v + UNDER) / (high + UNDER)) * (bottom - ROOM);
  const { d, points } = traceEase(readerOf(), spellSpring(spring), ROOM, right, y, seconds);
  const across = (v: number): Attributes => ({ x1: ROOM, x2: right, y1: px(y(v)), y2: px(y(v)) });
  const upright = (at: number): Attributes => ({ x1: px(at), x2: px(at), y1: 6, y2: Math.max(6, box.h - 6) });
  // Squeezed, the whole spring is laid between the keys: it lands on the key, and feels its share of that.
  const lands = squeezed ? seconds : spring.duration;
  const settles = x(lands);
  const feels = x(lands * feltShare(spring.bounce));
  return {
    marks: {
      zero: across(0),
      one: across(1),
      curve: { d },
      feels: upright(feels),
      settles: upright(settles),
      feelsWord: word(feels, 14, Math.min(settles, box.w) - feels < WORD && feels > WORD),
      settlesWord: word(settles, box.h - 8, box.w - settles < WORD),
    },
    points,
    seconds,
    squeezed,
  };
}

/** Where the dot stands: its middle on the curve's last point, in shares of the box, so it is in its place at any size
 *  the picture is drawn at, before the box has been measured too. */
export function standAt({ points }: Picture, box: Box): { left: string; top: string } {
  const [x, y] = points[points.length - 1] ?? [0, 0];
  return { left: `${roundTo((x / box.w) * 100, 3)}%`, top: `${roundTo((y / box.h) * 100, 3)}%` };
}

/** The dot's run along the drawn curve in the spring's own time, then a rest at its end: a keyframe for every point
 *  the curve is drawn through, from where the dot stands, so what moves is what is drawn. */
export function runOf({ points, seconds }: Picture): { frames: Keyframe[]; duration: number } {
  const from = points[0]?.[0] ?? 0;
  const end = points[points.length - 1] ?? [1, 0];
  const whole = seconds + REST;
  const frames: Keyframe[] = points.map(([x, y]) => ({ offset: (((x - from) / (end[0] - from)) * seconds) / whole, transform: `translate(${px(x - end[0])}px, ${px(y - end[1])}px)` }));
  frames.push({ offset: 1, transform: 'translate(0px, 0px)' });
  return { frames, duration: roundTo(whole * 1000, 1) };
}

// ------------------------------------------------------------------------------------------- what a pad stands on

/** An easing as a pad stands on it: the spring drawn for it, and its felt length as written and as kept. */
export type Stand = {
  ease: Ease;
  spring: Spring;
  /** The felt length the pad writes: to the hundredth, or to the thousandth it was set to or is too short for less. */
  felt: number;
  /** The felt length a change of the bounce keeps: the one written when the spring is that one, else the spring's own. */
  keeps: number;
};

/**
 * What a pad stands on for an easing. A spring is itself. Any other easing is drawn as the spring of no bounce that
 * settles where the easing lands: on the key, or, with no key to say how long it lasts, one that feels as long as a
 * reset's. It stays the easing it is until something is changed.
 */
export function standOn(ease: Ease, key: number | null): Stand {
  const own = springOf(ease);
  const spring = own ?? (key === null ? springByFeel(FEELS.reset, 0) : { duration: four(clamp(key, SPRING_DURATION[0], SPRING_DURATION[1])), bounce: 0 });
  const exact = feltOf(spring);
  const places = exact < 0.01 ? [3] : [2, 3];
  const spelled = places.map((to) => roundTo(exact, to)).find((felt) => springByFeel(felt, spring.bounce).duration === spring.duration);
  return { ease, spring, felt: spelled ?? roundTo(exact, places[0]!), keeps: spelled ?? exact };
}

/** How short and how long a pad lets a spring feel: 0.1 to 2 s, less where its bounce would take more than the ten
 *  seconds a spring may last (rounded inward), and always holding what it stands on. */
export function feltLimits(stand: Stand, bounce: number = stand.spring.bounce): [number, number] {
  const most = Math.floor(SPRING_DURATION[1] * feltShare(bounce) * 1000) / 1000;
  return [Math.min(FEELS.min, stand.felt), Math.max(Math.min(FEELS.max, most), stand.felt)];
}

/** The easing that feels `felt` seconds, its bounce kept; the very easing it stands on when that is what it feels. */
export const feeling = (stand: Stand, felt: number): Ease => (felt === stand.felt ? stand.ease : spellSpring(springByFeel(felt, stand.spring.bounce)));

/** The easing of another bounce, its felt length kept; the very easing it stands on when that is its bounce. */
export const bouncing = (stand: Stand, bounce: number): Ease => (bounce === stand.spring.bounce ? stand.ease : spellSpring(springByFeel(stand.keeps, bounce)));

/**
 * The easing after a drag over the picture, x and y pixels from where it was pressed (down is positive), as a bend of
 * a spring in a row is: sideways it feels a tenth longer or shorter each 6 px, up and down it bounces more or less.
 * Each lands on the marks of its control, `fine` times apart; one that has not left its mark is exactly as it was, so
 * a drag straight up keeps the felt length, and coming back gives the very easing the drag began from.
 */
export function bentBy(stand: Stand, x: number, y: number, fine: number): Ease {
  const marked = (to: number, from: number, step: number): number => (Math.round(to / step) === Math.round(from / step) ? from : roundTo(Math.round(to / step) * step, 4));
  const bounce = clamp(marked(stand.spring.bounce - y / STRENGTH_PX, stand.spring.bounce, BOUNCE.step * fine), BOUNCE.min, BOUNCE.max);
  const [least, most] = feltLimits(stand, bounce);
  const felt = clamp(marked(stand.felt * FELT_STEP ** (x / FELT_PX), stand.felt, FEELS.step * fine), least, most);
  if (felt === stand.felt) return bouncing(stand, bounce);
  return spellSpring(springByFeel(felt, bounce));
}
