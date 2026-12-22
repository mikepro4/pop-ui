'use client';
// The words of what stands on a timeline's moments: Beats, Markers and the work area. Only those parts import them. A
// consumer replaces any of them through MessagesProvider's `moments`. Every sentence is whole here, with its number or
// its name in it, so a language puts them in its own order.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type MomentsMessages = {
  /** Said of a moment that stands on a beat, after its time: "2.50 s · on the beat". */
  onTheBeat: string;
  /** How far a moment is from its nearest beat, in frames, after it or (negative) before it. */
  offTheBeat: (frames: number) => string;
  /** A cut set against the beat: its label, and where it stands ("The cut into this scene, 2 frames after the beat"). */
  cutAt: (label: string, place: string) => string;
};

export const MOMENTS_MESSAGES: MomentsMessages = {
  onTheBeat: 'on the beat',
  offTheBeat: (frames) => `${Math.abs(frames)} ${Math.abs(frames) === 1 ? 'frame' : 'frames'} ${frames > 0 ? 'after' : 'before'} the beat`,
  cutAt: (label, place) => `${label}, ${place}`,
};

/** The words in force where a part is drawn: POP UI's, with the consumer's `moments` over them. */
export function useMomentsWords(): MomentsMessages {
  const given = useMessages().moments;
  return useMemo(() => (given ? { ...MOMENTS_MESSAGES, ...given } : MOMENTS_MESSAGES), [given]);
}
