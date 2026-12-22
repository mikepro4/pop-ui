'use client';
// The words of the parts that say how things move (SpringPad, StaggerPad), kept in a module of their own, read only by
// those parts. A consumer replaces any of them through MessagesProvider's `motion`. Numbers come to them written
// already, in the page's own figures.
import { useMemo } from 'react';
import type { StaggerOrder } from '../time/stagger.ts';
import { useMessages } from './messages-provider.ts';
import { writeValue } from './sums.ts';

export type MotionMessages = {
  /** A spring's pad, and what its commits are called: "Spring". */
  spring: string;
  /** Its two controls: how long it feels and how much it bounces. */
  feels: string;
  bounce: string;
  /** The words beside the two marks on its picture; the key's stands where the spring lands when a key comes first. */
  marks: Readonly<Record<'feels' | 'settles' | 'key', string>>;
  /** Under the picture: "Feels 0.36 s", "Settles 0.60 s", "Past 4.6%". */
  feelsFor: (seconds: string) => string;
  settlesIn: (seconds: string) => string;
  goesPast: (percent: string) => string;
  /** In their place while the easing given is not a spring; no longer than they are, or their line has a hole. */
  shownAsSpring: string;
  /** The picture in words: "Spring: feels 0.36 seconds, bounce 0.3". */
  springPicture: (felt: string, bounce: string) => string;
  /** In the picture's tooltip: what a drag of it does. */
  dragHow: string;
  /** Said after a commit: "Spring, feels 0.36 seconds, settles 0.60 seconds, bounce 0.3". */
  springSaid: (felt: string, settles: string, bounce: string) => string;
  /** The commit that turned another easing into a spring. */
  becameSpring: string;
  settleOnKey: string;
  /** Why Settle on the key is there, in its tooltip and said after a commit. */
  squeezed: (settles: string, key: string) => string;

  /** A stagger's pad, and what its commits are called: "Stagger". */
  stagger: string;
  /** Over its curve: how the starts (up) lie over the pieces (across). */
  startOver: string;
  /** The curves it leads with, by what they do to the pieces: linear, in and out. */
  pace: string;
  paces: Readonly<Record<'even' | 'slowing' | 'quickening', string>>;
  /** The whole easing library, in its menu. */
  library: string;
  /** The bars, a piece's own name, its start in its tooltip and on the bar in hand, and both as a reader hears them. */
  starts: string;
  piece: (n: string) => string;
  startsAt: (seconds: string) => string;
  startTag: (seconds: string) => string;
  pieceStarts: (piece: string, seconds: string) => string;
  order: string;
  orders: Readonly<Record<StaggerOrder, string>>;
  /** The button that puts a random order in another one. */
  newOrder: string;
  gap: string;
  /** Beside the gap: "Spread 0.48 s · 12 pieces"; the count alone while several staggers are shown. */
  spreadOver: (seconds: string, pieces: string) => string;
  pieces: (count: number) => string;
  copyStagger: string;
  pasteStagger: string;
  noStagger: string;
  /** Said after a commit: "Stagger, 12 pieces over 0.48 seconds, from the middle, slowing". */
  staggerSaid: (name: string, pieces: string, seconds: string, order: StaggerOrder, pace: string) => string;
};

/** The five orders as they are said. */
const SAID: Readonly<Record<StaggerOrder, string>> = {
  forward: 'in reading order',
  backward: 'backwards',
  middle: 'from the middle',
  ends: 'from the ends',
  random: 'in a random order',
};

export const MOTION_MESSAGES: MotionMessages = {
  spring: 'Spring',
  feels: 'Feels',
  bounce: 'Bounce',
  marks: { feels: 'feels', settles: 'settles', key: 'the key' },
  feelsFor: (seconds) => `Feels ${seconds} s`,
  settlesIn: (seconds) => `Settles ${seconds} s`,
  goesPast: (percent) => `Past ${percent}%`,
  shownAsSpring: 'Not a spring. A change makes it one.',
  springPicture: (felt, bounce) => `Spring: feels ${felt} seconds, bounce ${bounce}`,
  dragHow: 'Drag it: up bouncier, down calmer, right longer, left shorter.',
  springSaid: (felt, settles, bounce) => `Spring, feels ${felt} seconds, settles ${settles} seconds, bounce ${bounce}`,
  becameSpring: 'Changed to a spring',
  settleOnKey: 'Settle on the key',
  squeezed: (settles, key) => `Squeezed to land on the key: it settles in ${settles} s, the key is at ${key} s`,
  stagger: 'Stagger',
  startOver: 'Start over the pieces',
  pace: 'Pace',
  paces: { even: 'Even', slowing: 'Slowing', quickening: 'Quickening' },
  library: 'Library…',
  starts: 'When each piece starts',
  piece: (n) => `Piece ${n}`,
  startsAt: (seconds) => `Starts at ${seconds} s`,
  startTag: (seconds) => `${seconds} s`,
  pieceStarts: (piece, seconds) => `${piece}, starts at ${seconds} seconds`,
  order: 'Order',
  orders: { forward: 'Reading', backward: 'Backwards', middle: 'Middle', ends: 'Ends', random: 'Random' },
  newOrder: 'New order',
  gap: 'Gap',
  spreadOver: (seconds, pieces) => `Spread ${seconds} s · ${pieces}`,
  pieces: (count) => (count === 1 ? '1 piece' : `${count} pieces`),
  copyStagger: 'Copy the stagger',
  pasteStagger: 'Paste the stagger',
  noStagger: 'No stagger to paste',
  staggerSaid: (name, pieces, seconds, order, pace) => `${name}, ${pieces} over ${seconds} seconds, ${SAID[order]}, ${pace.toLowerCase()}`,
};

/** A length of time as these words have it, in the page's own figures: to the hundredth of a second, to the tenth from
 *  ten up (as wide), and to the thousandth where a hundredth would say nothing of it. */
export function writeSeconds(seconds: number, locale?: string): string {
  const places = seconds >= 9.995 ? 1 : seconds > 0 && seconds < 0.01 ? 3 : 2;
  return writeValue(seconds, { locale, decimals: places, precision: places });
}

/** The words of motion in force where a part is drawn: POP UI's, with the consumer's over them. */
export function useMotionMessages(): MotionMessages {
  const given = useMessages().motion;
  return useMemo(() => (given ? { ...MOTION_MESSAGES, ...given } : MOTION_MESSAGES), [given]);
}
