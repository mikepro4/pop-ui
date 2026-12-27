'use client';
// The words of the timeline: the Timeline, its rows and keys, the Ruler, the Playhead, the Transport, the KeyPopover
// and the FoldStrip. Only the timeline's parts import them, so a page that draws no timeline carries none. A
// MessagesProvider given `timeline` replaces any of them (only the words it names). The words it shares with the
// easing parts (the easings' names, Easy ease, Hold, the key's name, Fit …) are theirs, read from `ease`, so a word
// translated once reads the same in both.
import { useMemo } from 'react';
import { EASE_MESSAGES, type EaseMessages } from './ease-messages.ts';
import { useMessages } from './messages-provider.ts';
import { useEaseWords } from './use-ease-words.ts';

/** The easing parts' words the timeline says too. */
const SHARED = ['copyEasing', 'easeIn', 'easeOut', 'easing', 'easyEase', 'fit', 'hold', 'keyAt', 'keyValue', 'linear', 'moveKeys', 'nextKey', 'pasteEasing', 'previousKey', 'secondsShort', 'selectEveryKey', 'snappingOff', 'snappingOn', 'softer', 'speed', 'stronger'] as const;
type Shared = (typeof SHARED)[number];
const shared = (ease: EaseMessages): Pick<EaseMessages, Shared> => Object.fromEntries(SHARED.map((k) => [k, ease[k]])) as Pick<EaseMessages, Shared>;

/** The kinds of easing a key's name says, by the model's kind. */
export type KindWords = Readonly<Record<'linear' | 'hold' | 'curve' | 'spring' | 'steps' | 'points' | 'smooth', string>>;

export type TimelineMessages = {
  timeline: string;
  /** The transport's toolbar. */
  transport: string;
  play: string;
  pause: string;
  /** Play armed while getting ready. */
  playWhenReady: string;
  toStart: string;
  /** Why Previous keyframe is off. */
  noKeyBefore: string;
  /** Why Next keyframe is off. */
  noKeyAfter: string;
  loopOn: string;
  loopOff: string;
  timeAtPlayhead: string;
  snapping: string;
  zoomIn: string;
  zoomOut: string;
  more: string;
  fold: string;
  unfold: string;
  whereInTime: string;
  keyframe: string;
  keyframes: (count: number) => string;
  /** Keys too close to tell apart at this zoom, drawn as one run: "Opacity, 4 keyframes from 1.20 to 1.31 seconds". */
  runOf: (row: string, count: number, from: string, to: string) => string;
  kinds: KindWords;
  cannotFollow: string;
  chosen: (count: number) => string;
  stretchKeys: string;
  addKeys: string;
  deleteKeys: string;
  pasteKeys: string;
  /** Why Paste easing is off. */
  noEasingCopied: string;
  duplicateKeys: string;
  keyTime: string;
  moveBar: string;
  /** The label of the commit that moves a group (`rowsBy="moment"`), and how many layers it is said to hold. */
  moveGroup: string;
  layersIn: (count: number) => string;
  /** The number of a row beside others of its name: "#2". */
  ordinal: (place: number) => string;
  barStart: string;
  barEnd: string;
  /** A bar's description: "from 0.40 to 3.00 seconds". */
  span: (from: string, to: string) => string;
  bar: string;
  value: string;
  time: string;
  arrives: string;
  /** The KeyPopover's name: "Keyframe of Opacity at 0.90 seconds" or "3 keyframes of Opacity". */
  keyOf: (row: string, count: number, seconds: string) => string;
  framesShort: string;
  /** The playhead said: "2.17 seconds, frame 52". */
  atFrame: (seconds: string, frame: number) => string;
  /** The FoldStrip said: "2.17 seconds of 12.00, part 2 of 6". */
  ofSpans: (seconds: string, length: string, span: number, spans: number) => string;
  secondsAndFrames: string;
  timecode: string;
  copy: string;
  paste: string;
  duplicate: string;
  delete: string;
  selectRowKeys: string;
  addKeyHere: string;
  open: string;
  close: string;
  /** A beat bar on the ruler: "bar 3". */
  beatBar: (n: number) => string;
  /** The key popover's six quick easings. */
  picks: Readonly<Record<'linear' | 'out' | 'in' | 'inOut' | 'hold' | 'spring', string>>;
  /** The edge that resizes the timeline. */
  height: string;
  /** The edge of the name column. */
  namesWidth: string;
};

export const TIMELINE_MESSAGES: TimelineMessages = {
  timeline: 'Timeline',
  transport: 'Transport',
  play: 'Play',
  pause: 'Pause',
  playWhenReady: 'Play when ready',
  toStart: 'To the start',
  noKeyBefore: 'No keyframe before the playhead',
  noKeyAfter: 'No keyframe after the playhead',
  loopOn: 'Loops: on',
  loopOff: 'Loops: off',
  timeAtPlayhead: 'Time at the playhead',
  snapping: 'Snapping',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  more: 'More',
  fold: 'Fold the timeline',
  unfold: 'Unfold the timeline',
  whereInTime: 'Where in time: press to jump, drag to scrub',
  keyframe: 'keyframe',
  keyframes: (count) => (count === 1 ? '1 keyframe' : `${count} keyframes`),
  runOf: (row, count, from, to) => `${row}, ${count} keyframes from ${from} to ${to} seconds`,
  kinds: { linear: 'straight', hold: 'held', curve: 'eased', spring: 'sprung', steps: 'in steps', points: 'on its own curve', smooth: 'smooth' },
  cannotFollow: 'This easing cannot be followed: it plays as a straight line.',
  chosen: (count) => (count === 1 ? '1 keyframe chosen' : `${count} keyframes chosen`),
  stretchKeys: 'Stretch keyframes',
  addKeys: 'Add keyframes',
  deleteKeys: 'Delete keyframes',
  pasteKeys: 'Paste keyframes',
  noEasingCopied: 'No easing copied yet',
  duplicateKeys: 'Duplicate keyframes',
  keyTime: 'Keyframe time',
  moveBar: 'Move bar',
  moveGroup: 'Move group',
  layersIn: (count) => (count === 1 ? '1 layer' : `${count} layers`),
  ordinal: (place) => `#${place}`,
  barStart: 'Bar start',
  barEnd: 'Bar end',
  span: (from, to) => `from ${from} to ${to} seconds`,
  bar: 'bar',
  value: 'Value',
  time: 'Time',
  arrives: 'Arrives',
  keyOf: (row, count, seconds) => (count === 1 ? `Keyframe of ${row} at ${seconds} seconds` : `${count} keyframes of ${row}`),
  framesShort: 'f',
  atFrame: (seconds, frame) => `${seconds} seconds, frame ${frame}`,
  ofSpans: (seconds, length, span, spans) => (spans > 1 ? `${seconds} seconds of ${length}, part ${span} of ${spans}` : `${seconds} seconds of ${length}`),
  secondsAndFrames: 'Seconds and frames',
  timecode: 'Timecode',
  copy: 'Copy',
  paste: 'Paste',
  duplicate: 'Duplicate',
  delete: 'Delete',
  selectRowKeys: 'Select its keyframes',
  addKeyHere: 'Add a keyframe here',
  open: 'Open',
  close: 'Fold',
  beatBar: (n) => `bar ${n}`,
  picks: { linear: 'Linear', out: 'Ease out', in: 'Ease in', inOut: 'Ease in and out', hold: 'Hold', spring: 'Spring, bouncy' },
  height: 'Height of the timeline',
  namesWidth: 'Width of the names',
};

/** Every word a part of the timeline says: its own and those it shares with the easing parts. */
export type TimelineWords = TimelineMessages & Pick<EaseMessages, Shared>;

/** A row's name as it is said, and written where one line holds all of it: with its number beside others of the name, where it has one. */
export const namedRow = ({ name, ordinal }: { name: string; ordinal?: number }, words: TimelineWords): string => (ordinal === undefined ? name : `${name} ${words.ordinal(ordinal)}`);

/** The English words, for what is read outside a part (the menus as data). */
export const TIMELINE_WORDS: TimelineWords = { ...shared(EASE_MESSAGES), ...TIMELINE_MESSAGES };

/** The timeline's words where a part is drawn: its own (with what a MessagesProvider gave as `timeline`) and the shared ones from `ease`. */
export function useTimelineWords(): TimelineWords {
  const ease = useEaseWords();
  const given = useMessages().timeline;
  return useMemo(() => ({ ...shared(ease), ...TIMELINE_MESSAGES, ...given }), [ease, given]);
}
