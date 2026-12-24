'use client';
// The words of the transitions over a film's strip: kept in a module of their own, read only by that part, so a page
// without it pays nothing for them. A consumer replaces any of them through MessagesProvider's `transitions`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';
import { saidLength } from './scenes-messages.ts';

export type TransitionsMessages = {
  /** The row of them, beside the scenes. */
  transitions: string;
  /** What each of them is, said in the place of a cell of a table. */
  transition: string;
  /** A cut with no transition on it: its name, as a kind's is. */
  cut: string;
  /** One said: "Dissolve from scene 29 to scene 30, 12 frames"; a cut has no frames to say. */
  transitionAt: (kind: string, from: number, to: number, frames: number) => string;
  /** A length: "18 frames", and the word for frames beside a number. */
  frames: (frames: number) => string;
  framesShort: string;
  /** Said, and written over the end in hand, where it can go no farther: "At most 24 frames". */
  atMost: (frames: number) => string;
  /** Over a cut in hand: how far it has gone, and the lengths of its two scenes: "+3 f · 2.13 s | 2.37 s". */
  cutBy: (frames: number, before: string, after: string) => string;
  /** The same for a scene that can be made no shorter, in the place of its length there: "at least 2 s". */
  atLeast: (length: string) => string;
  /** A cut against the film's beat. */
  onTheBeat: string;
  offTheBeat: (frames: number) => string;
  /** What each change is called in the history. */
  lengthen: string;
  shorten: string;
  moveCut: string;
  changeKind: string;
  changeEasing: string;
  noTransition: string;
  /** Said after a change: its name, what it left (nothing, for a plain cut), and how long the film then plays, where that is another length. */
  changed: (label: string, to: string, film?: number) => string;
  /** Said after a cut is moved: the lengths it left its two scenes. */
  cutMoved: (label: string, from: number, seconds: number, to: number, nextSeconds: number) => string;
  /** The menu, and what is opened from it. */
  edit: string;
  chooseKind: string;
  kind: string;
  itsEasing: string;
  play: string;
  playShort: string;
  longer: string;
  shorter: string;
  earlier: string;
  later: string;
  toTheBeat: string;
  /** Why it cannot be put there: it is, or a scene beside it would be too short. */
  isOnTheBeat: string;
  noRoom: string;
  /** The length, on the row where it is typed. */
  length: string;
};

const framesOf = (n: number): string => `${n.toLocaleString('en')} ${n === 1 ? 'frame' : 'frames'}`;

export const TRANSITIONS_MESSAGES: TransitionsMessages = {
  transitions: 'Transitions',
  transition: 'transition',
  cut: 'Cut',
  transitionAt: (kind, from, to, frames) => `${kind} from scene ${from} to scene ${to}${frames ? `, ${framesOf(frames)}` : ''}`,
  frames: framesOf,
  framesShort: 'f',
  atMost: (frames) => `At most ${framesOf(frames)}`,
  cutBy: (frames, before, after) => `${frames > 0 ? '+' : frames < 0 ? '−' : ''}${Math.abs(frames)} f · ${before} | ${after}`,
  atLeast: (length) => `at least ${length}`,
  onTheBeat: 'On the beat',
  offTheBeat: (frames) => `${framesOf(Math.abs(frames))} ${frames < 0 ? 'before' : 'after'} the beat`,
  lengthen: 'Lengthen the transition',
  shorten: 'Shorten the transition',
  moveCut: 'Move the cut',
  changeKind: 'Change the transition',
  changeEasing: 'Transition easing',
  noTransition: 'Cut, no transition',
  changed: (label, to, film) => [label, to, film === undefined ? '' : `the film ${saidLength(film)}`].filter(Boolean).join(', '),
  cutMoved: (label, from, seconds, to, nextSeconds) => `${label}, scene ${from} ${saidLength(seconds)}, scene ${to} ${saidLength(nextSeconds)}`,
  edit: 'Length and easing…',
  chooseKind: 'Choose a transition…',
  kind: 'Transition',
  itsEasing: 'Its easing',
  play: 'Play it',
  playShort: 'Play',
  longer: 'Longer by a frame',
  shorter: 'Shorter by a frame',
  earlier: 'Cut a frame earlier',
  later: 'Cut a frame later',
  toTheBeat: 'Put the cut on the beat',
  isOnTheBeat: 'It is on the beat',
  noRoom: 'A scene beside it is too short for that',
  length: 'Length',
};

/** The words in force where a part is drawn: POP UI's, with the consumer's `transitions` over them. */
export function useTransitionsMessages(): TransitionsMessages {
  const given = useMessages().transitions;
  return useMemo(() => (given ? { ...TRANSITIONS_MESSAGES, ...given } : TRANSITIONS_MESSAGES), [given]);
}
