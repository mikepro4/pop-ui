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

  /** The flags on the ruler, as a group; and one of them, in the head of its popover. */
  markers: string;
  marker: string;
  /** What a new marker is called until it is named: "Marker 3". */
  markerNamed: (n: number) => string;
  /** A flag's name: "Lands, marker at 0.90 seconds". */
  markerAt: (name: string, seconds: string) => string;
  /** The grip at the end of a long marker: "Lands, its end". */
  markerEnd: (name: string) => string;
  /** How long a marker is, after its moment: "0.50 seconds long". */
  markerLong: (seconds: string) => string;
  /** Said of a moment that stands on a marker, after its time: "0.90 s · at Lands". */
  atMarker: (name: string) => string;
  /** The same of a moment that stands on an end of the span that loops. */
  atLoopStart: string;
  atLoopEnd: string;
  /** Under a name rested on: its moment, and how long it is. */
  tipAt: (seconds: string) => string;
  tipLong: (seconds: string) => string;
  /** The four fields of a marker's popover. */
  markerName: string;
  markerTime: string;
  markerLength: string;
  markerColour: string;
  /** A marker's colours: none, and the seven kind hues by their slots. */
  noHue: string;
  hues: Readonly<Record<'1' | '2' | '3' | '4' | '5' | '6' | '7', string>>;
  /** What each change is called in a history, and said aloud. */
  addMarker: string;
  moveMarker: string;
  renameMarker: string;
  lengthenMarker: string;
  colourMarker: string;
  deleteMarker: string;
  /** The lines of the ruler's menu, and of a marker's. */
  addMarkerHere: string;
  rename: string;
  lengthen: string;

  /** The span that loops, as a whole. */
  loopRange: string;
  /** Its two grips. */
  loopFrom: string;
  loopTo: string;
  /** The span said: "Loops from 0.40 to 2.60 seconds". */
  loops: (from: string, to: string) => string;
  /** The ruler's lines, and what they are called in a history. */
  loopFromHere: string;
  loopToHere: string;
  clearLoop: string;
  /** What a drag of a grip, or of the whole span, is called in a history. */
  loopStart: string;
  loopEnd: string;
  moveLoop: string;
};

export const MOMENTS_MESSAGES: MomentsMessages = {
  onTheBeat: 'on the beat',
  offTheBeat: (frames) => `${Math.abs(frames)} ${Math.abs(frames) === 1 ? 'frame' : 'frames'} ${frames > 0 ? 'after' : 'before'} the beat`,
  cutAt: (label, place) => `${label}, ${place}`,

  markers: 'Markers',
  marker: 'Marker',
  markerNamed: (n) => `Marker ${n}`,
  markerAt: (name, seconds) => `${name}, marker at ${seconds} seconds`,
  markerEnd: (name) => `${name}, its end`,
  markerLong: (seconds) => `${seconds} seconds long`,
  atMarker: (name) => `at ${name}`,
  atLoopStart: 'at the loop start',
  atLoopEnd: 'at the loop end',
  tipAt: (seconds) => `At ${seconds} s`,
  tipLong: (seconds) => `Long ${seconds} s`,
  markerName: 'Name',
  markerTime: 'At',
  markerLength: 'Long',
  markerColour: 'Colour',
  noHue: 'None',
  hues: { 1: 'Blue', 2: 'Violet', 3: 'Pink', 4: 'Green', 5: 'Teal', 6: 'Neutral', 7: 'Orange' },
  addMarker: 'Add marker',
  moveMarker: 'Move marker',
  renameMarker: 'Rename marker',
  lengthenMarker: 'Change marker length',
  colourMarker: 'Change marker colour',
  deleteMarker: 'Delete marker',
  addMarkerHere: 'Add a marker here',
  rename: 'Rename',
  lengthen: 'Long…',

  loopRange: 'Loop range',
  loopFrom: 'Loop from',
  loopTo: 'Loop to',
  loops: (from, to) => `Loops from ${from} to ${to} seconds`,
  loopFromHere: 'Loop from here',
  loopToHere: 'Loop to here',
  clearLoop: 'Clear the loop range',
  loopStart: 'Loop start',
  loopEnd: 'Loop end',
  moveLoop: 'Move the loop range',
};

/** The words in force where a part is drawn: POP UI's, with the consumer's `moments` over them. */
export function useMomentsWords(): MomentsMessages {
  const given = useMessages().moments;
  return useMemo(() => (given ? { ...MOMENTS_MESSAGES, ...given } : MOMENTS_MESSAGES), [given]);
}
