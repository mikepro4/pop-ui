import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Ruler',
  family: 'time',
  release: '0.1',
  entry: '/draft',
  exports: [
    'Ruler',
    'RulerProps',
  ],
  purpose: 'Time written along the top of the lanes: seconds, and the piece’s own frames when a frame is wide enough to count, at its own rate (24, 25, 30, 60); beats when a tempo is given. A press anywhere on it scrubs the playhead.',
  anatomy: [
    { part: 'Ruler', measure: '28 px tall, sticky at the top of the lanes, on the panel’s ground with a straight hairline under it' },
    { part: 'Numbers', measure: '10 px weight 500, tabular: whole seconds in ink 2 (“1s”), halves “1.5s”, frames “12f” in ink 3; a number at least 150 px from the next while it counts frames and 110 px while it counts seconds. The last stands before its mark, inside the lanes' },
    { part: 'Steps', measure: 'Chosen from the divisors of the rate: at 24, 1, 2, 3, 4, 6, 8 or 12 frames, then 1, 2, 5, 10, 30 and 60 seconds and so on up to an hour; never 5 and 15 frames at 24' },
    { part: 'Ticks', measure: '1 px in the disabled ink, 4 px tall at the foot, 8 px under a number; a tick a frame once a frame is 5 px wide or more' },
    { part: 'End', measure: 'A 1 px line in ink 2 with a small notch at the length' },
    { part: 'Beats', measure: 'With the Timeline’s tempo alone: a faint tick a beat once a beat is 4 px wide (6 px tall, the ink at 10%), a taller one a bar of four (10 px); “bar 3” (10 px, ink 3) after its tick when a bar is 72 px wide or more. A Beats part in the Timeline brings its own first beat, bars and ticks: see Beats' },
    { part: 'Flag and peek', measure: 'Drawn by Playhead on the ruler: see Playhead' },
  ],
  api: `import type { JSX } from 'react';

/** Timeline.Ruler: seconds and frames along the top of the lanes; a press scrubs (the Timeline's). */
export function Ruler(props: RulerProps): JSX.Element | null;

export type RulerProps = {
  /** Beats from the Timeline's tempo, or from a Beats in it. Default true when there is one. */
  beats?: boolean;
  /** Seconds and frames (default) or timecode, mm:ss:ff. */
  format?: 'seconds' | 'timecode';
  onFormat?(format: 'seconds' | 'timecode'): void;
};`,
  example: `function Film({ rows }: { rows: readonly TimelineRow[] }) {
  const [format, setFormat] = useState<'seconds' | 'timecode'>('seconds');
  const [time, setTime] = useState(0);
  return (
    <Timeline length={12} fps={25} tempo={128} time={time} onTime={setTime} rows={rows}>
      <Timeline.Ruler format={format} onFormat={setFormat} />
      <Timeline.Playhead />
    </Timeline>
  );
}`,
  contract: [
    'The steps follow the piece’s rate: a major step is the least divisor of the rate whose numbers stand at least 150 px apart, or else the least step of whole seconds that puts them at least 110 px apart; a minor step is the finest divisor of the major that is 5 px wide or more. A rate such as 23.976 is counted as 24.',
    'A press anywhere on the ruler is a scrub of the playhead (Playhead’s contract), the same as a press on the flag.',
    'Numbers of seconds are written by Intl.NumberFormat in the browser’s own language; frames and timecode in plain figures. “s” and “f” are messages.',
    'Beats are drawn only; holding a drag to them is the Beats part’s.',
    'format sets how the ruler and the playhead’s flag write a moment. Its menu’s lines call onFormat: keep the answer in your state, or nothing changes.',
    'Never: draws a number that would touch the next; puts numbers of frames that are not frames of the piece’s rate.',
  ],
  states: [
    { state: 'rest', shows: 'Numbers and ticks; the flag of the playhead; the end.' },
    { state: 'hover', shows: 'The cursor ew-resize; under a mouse, the peek’s pill with its time under the pointer.' },
    { state: 'scrubbing', shows: 'The flag follows the pointer; the peek hides.' },
    { state: 'focus', shows: 'The ruler is the playhead’s slider: an even 1.5 px accent ring inside it.' },
  ],
  keys: [
    { keys: '← →', does: 'With the ruler focused: a frame (⇧ ten).' },
    { keys: 'PgUp PgDn', does: 'A second back or on.' },
    { keys: 'Home', does: 'To the start.' },
    { keys: 'End', does: 'To the end.' },
    { keys: '⇧ F10', does: 'The ruler’s menu: Seconds and frames, Timecode, Fit, and the lines Markers adds.' },
  ],
  pointer: [
    'Press and drag: scrub.',
    'Right click: the ruler’s menu at the pointer.',
    'Pinch over it, or ⌘ with the wheel: the timeline’s zoom about the fingers.',
  ],
  touch: [
    'Still 28 px tall: it is mostly read. A finger scrubs along it as along the play strip, and one held still opens its menu.',
  ],
  a11y: {
    role: 'It is the playhead’s slider (the APG Slider pattern): aria-valuemin 0, aria-valuemax the length, aria-valuenow the time at rest. Its numbers are aria-hidden.',
    name: 'messages.timeline.timeAtPlayhead, “Time at the playhead”.',
    says: 'Its value text, “2.17 seconds, frame 52”, and what stands there when a part says so: “on the beat”, “at Lands”.',
  },
  tokens: [
    '--pu-ground-panel',
    '--pu-line',
    '--pu-hairline',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-timeline-inset',
    '--pu-timeline-ruler',
    '--pu-timeline-beat',
  ],
  doDont: [
    { do: 'Give the piece’s own rate (fps): steps of 6 and 12 at 24.', dont: 'Count frames at a rate the piece does not play.' },
    { do: 'Keep numbers apart by the rule.', dont: 'Squeeze a number into every step at every zoom.' },
  ],
  size: 35283,
};
