'use client';
// The words of the parts that say how things move (SpringPad, StaggerPad), kept in a module of their own, read only by
// those parts. A consumer replaces any of them through MessagesProvider's `motion`. Numbers come to them written
// already, in the page's own figures.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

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
  /** In their place while the easing given is not a spring. */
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
};

export const MOTION_MESSAGES: MotionMessages = {
  spring: 'Spring',
  feels: 'Feels',
  bounce: 'Bounce',
  marks: { feels: 'feels', settles: 'settles', key: 'the key' },
  feelsFor: (seconds) => `Feels ${seconds} s`,
  settlesIn: (seconds) => `Settles ${seconds} s`,
  goesPast: (percent) => `Past ${percent}%`,
  shownAsSpring: 'Shown as a spring. A change makes it one.',
  springPicture: (felt, bounce) => `Spring: feels ${felt} seconds, bounce ${bounce}`,
  dragHow: 'Drag it: up bouncier, down calmer, right longer, left shorter.',
  springSaid: (felt, settles, bounce) => `Spring, feels ${felt} seconds, settles ${settles} seconds, bounce ${bounce}`,
  becameSpring: 'Changed to a spring',
  settleOnKey: 'Settle on the key',
  squeezed: (settles, key) => `Squeezed to land on the key: it settles in ${settles} s, the key is at ${key} s`,
};

/** The words of motion in force where a part is drawn: POP UI's, with the consumer's over them. */
export function useMotionMessages(): MotionMessages {
  const given = useMessages().motion;
  return useMemo(() => (given ? { ...MOTION_MESSAGES, ...given } : MOTION_MESSAGES), [given]);
}
