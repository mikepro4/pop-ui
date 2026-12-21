'use client';
// The words of the timeline: the Timeline, its rows and keys, the Ruler, the Playhead, the Transport, the KeyPopover
// and the FoldStrip. Only the timeline's parts import them, so a page that draws no timeline carries none. A
// MessagesProvider given `timeline` replaces any of them (only the words it names).
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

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
  previousKey: string;
  nextKey: string;
  /** Why Previous keyframe is off. */
  noKeyBefore: string;
  /** Why Next keyframe is off. */
  noKeyAfter: string;
  loopOn: string;
  loopOff: string;
  speed: string;
  timeAtPlayhead: string;
  snapping: string;
  snappingOn: string;
  snappingOff: string;
  zoomIn: string;
  zoomOut: string;
  fit: string;
  more: string;
  fold: string;
  unfold: string;
  whereInTime: string;
  keyframe: string;
  keyframes: (count: number) => string;
  /** A key's name: "Opacity, key at 0.90 seconds, 100%, eased". */
  keyAt: (row: string, seconds: string, value: string, kind: string) => string;
  /** Keys too close to tell apart at this zoom, drawn as one run: "Opacity, 4 keyframes from 1.20 to 1.31 seconds". */
  runOf: (row: string, count: number, from: string, to: string) => string;
  kinds: KindWords;
  cannotFollow: string;
  chosen: (count: number) => string;
  moveKeys: string;
  stretchKeys: string;
  addKeys: string;
  deleteKeys: string;
  pasteKeys: string;
  duplicateKeys: string;
  keyValue: string;
  keyTime: string;
  easing: string;
  moveBar: string;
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
  copyEasing: string;
  pasteEasing: string;
  easyEase: string;
  easeIn: string;
  easeOut: string;
  linear: string;
  hold: string;
  stronger: string;
  softer: string;
  secondsShort: string;
  framesShort: string;
  /** The playhead said: "2.17 seconds, frame 52". */
  atFrame: (seconds: string, frame: number) => string;
  /** The FoldStrip said: "2.17 seconds of 12, scene 2 of 6". */
  ofSpans: (seconds: string, length: string, span: number, spans: number) => string;
  secondsAndFrames: string;
  timecode: string;
  copy: string;
  paste: string;
  duplicate: string;
  delete: string;
  selectEveryKey: string;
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
  previousKey: 'Previous keyframe',
  nextKey: 'Next keyframe',
  noKeyBefore: 'No keyframe before the playhead',
  noKeyAfter: 'No keyframe after the playhead',
  loopOn: 'Loops: on',
  loopOff: 'Loops: off',
  speed: 'Speed',
  timeAtPlayhead: 'Time at the playhead',
  snapping: 'Snapping',
  snappingOn: 'Snapping: on',
  snappingOff: 'Snapping: off',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fit: 'Fit',
  more: 'More',
  fold: 'Fold the timeline',
  unfold: 'Unfold the timeline',
  whereInTime: 'Where in time: press to jump, drag to scrub',
  keyframe: 'keyframe',
  keyframes: (count) => (count === 1 ? '1 keyframe' : `${count} keyframes`),
  keyAt: (row, seconds, value, kind) => `${row}, key at ${seconds} seconds, ${value}, ${kind}`,
  runOf: (row, count, from, to) => `${row}, ${count} keyframes from ${from} to ${to} seconds`,
  kinds: { linear: 'straight', hold: 'held', curve: 'eased', spring: 'sprung', steps: 'in steps', points: 'on its own curve', smooth: 'smooth' },
  cannotFollow: 'This easing cannot be followed: it plays as a straight line.',
  chosen: (count) => (count === 1 ? '1 keyframe chosen' : `${count} keyframes chosen`),
  moveKeys: 'Move keyframes',
  stretchKeys: 'Stretch keyframes',
  addKeys: 'Add keyframes',
  deleteKeys: 'Delete keyframes',
  pasteKeys: 'Paste keyframes',
  duplicateKeys: 'Duplicate keyframes',
  keyValue: 'Keyframe value',
  keyTime: 'Keyframe time',
  easing: 'Easing',
  moveBar: 'Move bar',
  barStart: 'Bar start',
  barEnd: 'Bar end',
  span: (from, to) => `from ${from} to ${to} seconds`,
  bar: 'bar',
  value: 'Value',
  time: 'Time',
  arrives: 'Arrives',
  keyOf: (row, count, seconds) => (count === 1 ? `Keyframe of ${row} at ${seconds} seconds` : `${count} keyframes of ${row}`),
  copyEasing: 'Copy easing',
  pasteEasing: 'Paste easing',
  easyEase: 'Easy ease',
  easeIn: 'Ease in',
  easeOut: 'Ease out',
  linear: 'Linear',
  hold: 'Hold',
  stronger: 'Stronger',
  softer: 'Softer',
  secondsShort: 's',
  framesShort: 'f',
  atFrame: (seconds, frame) => `${seconds} seconds, frame ${frame}`,
  ofSpans: (seconds, length, span, spans) => (spans > 1 ? `${seconds} seconds of ${length}, part ${span} of ${spans}` : `${seconds} seconds of ${length}`),
  secondsAndFrames: 'Seconds and frames',
  timecode: 'Timecode',
  copy: 'Copy',
  paste: 'Paste',
  duplicate: 'Duplicate',
  delete: 'Delete',
  selectEveryKey: 'Select every keyframe',
  selectRowKeys: 'Select its keyframes',
  addKeyHere: 'Add a keyframe here',
  open: 'Open',
  close: 'Fold',
  beatBar: (n) => `bar ${n}`,
  picks: { linear: 'Linear', out: 'Ease out', in: 'Ease in', inOut: 'Ease in and out', hold: 'Hold', spring: 'Spring, bouncy' },
  height: 'Height of the timeline',
  namesWidth: 'Width of the names',
};

/** The timeline's words where a part is drawn: the defaults, with what a MessagesProvider gave as `timeline`. */
export function useTimelineWords(): TimelineMessages {
  const given = useMessages().timeline;
  return useMemo(() => (given ? { ...TIMELINE_MESSAGES, ...given } : TIMELINE_MESSAGES), [given]);
}
