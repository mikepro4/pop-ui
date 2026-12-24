import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Playhead',
  family: 'time',
  release: '0.1',
  entry: '/draft',
  exports: [
    'Playhead',
    'PlayheadProps',
  ],
  purpose: 'The moment: a line through every lane with a flag on the ruler that says its time, and a grey peek line wherever a mouse rests. Scrubbed or played, it moves by a CSS variable, at most once a frame, without React drawing the page.',
  anatomy: [
    { part: 'Line', measure: '1 px of ink 1 through every lane, centred on its moment (−0.5 px)' },
    { part: 'Flag', measure: 'A 16 px pill on the ruler: 10 px weight 650, tabular, in the inverse ink on ink 1, 5 px of padding at the sides, 5 px from the ruler’s top', note: 'Grabbed like the ruler' },
    { part: 'Peek line', measure: '1 px of the ink at 16% through the lanes, its time on the ruler in a pill of the raised ground (10 px weight 500, ink 2)', note: 'Hidden while scrubbing or dragging' },
    { part: 'Placement', measure: 'x = 12 px + t × pixels a second, in the timeline’s own pixels; the pointer’s place divided by the drawn scale' },
  ],
  api: `import type { JSX } from 'react';

/** Timeline.Playhead: the moment's line and flag, and the peek line. */
export function Playhead(props: PlayheadProps): JSX.Element | null;

export type PlayheadProps = {
  /** The flag with its time on the ruler. Default true. */
  flag?: boolean;
  /** The peek line where the pointer rests. Default true (never under touch). */
  peek?: boolean;
};`,
  example: `function Scrubbed({ rows, draw }: { rows: readonly TimelineRow[]; draw: (t: number) => void }) {
  const [time, setTime] = useState(0);
  return (
    <Timeline length={3} fps={24} time={time} onTime={setTime} onTimeInput={draw} rows={rows}>
      <Timeline.Ruler />
      <Timeline.Playhead />
    </Timeline>
  );
}`,
  contract: [
    'While scrubbed (a press on the ruler or the flag) the line, the flag and the clock move at most once a frame, by --pu-timeline-at and a few text writes; no React render per move.',
    'The scrub reports onTimeInput(t) at most once a frame and onTime(t, "scrub") once on release, on a frame of fps, or on a marker, an end of the loop, a cut or a beat within 6 px, where Markers or Beats bring one; ⌃ frees it. Esc during a scrub returns it to where it was, with onTimeInput of that moment and no onTime (nothing changed).',
    'While a clock plays, clock.listen(draw) moves it the same way; when the clock stops, the Timeline’s time prop is where it rests.',
    'The line and the peek sit exactly under the pointer at any scale the timeline is drawn at (the pointer’s place divided by getBoundingClientRect().width ÷ offsetWidth).',
    'The flag says the moment in the ruler’s format, the peek its own in seconds; neither moves anything under the pointer.',
    'Never: a React state per frame; an easing of the line toward the pointer; the peek under a finger (no hover).',
  ],
  states: [
    { state: 'rest', shows: 'The line and the flag at the time.' },
    { state: 'hover', shows: 'Under a mouse the peek line and its time; the playhead stays.' },
    { state: 'scrubbing', shows: 'The line and the flag under the pointer; the peek hidden.' },
    { state: 'focus', shows: 'The ruler, which carries the slider, shows an even 1.5 px accent ring inside.' },
  ],
  keys: [
    { keys: '← →', does: 'With the ruler focused, or elsewhere in the timeline where nothing else takes the arrows: a frame back or on (⇧ ten).' },
    { keys: 'PgUp PgDn', does: 'A second back or on.' },
    { keys: 'Home', does: 'The start.' },
    { keys: 'End', does: 'The end.' },
    { keys: 'Esc', does: 'During a scrub: back to where it was.' },
  ],
  pointer: [
    'Press the ruler or the flag and drag: scrub.',
    'Rest a mouse over the lanes or the ruler: the peek line.',
  ],
  touch: [
    'The same, without the peek; a finger scrubs by the ruler, and by the play strip (FoldStrip’s touch form), where a second finger held makes it ten times finer.',
    'A drag on the ruler that starts in the outer 16 px of the screen starts nothing.',
  ],
  a11y: {
    role: 'slider (the APG Slider pattern), on the ruler.',
    name: 'messages.timeline.timeAtPlayhead, “Time at the playhead”.',
    says: '“2.17 seconds, frame 52” through aria-valuetext, written when a scrub or a step ends (never per frame).',
    notes: [
      'aria-valuemin 0, aria-valuemax the length, aria-valuenow the time at rest.',
      'The line, the flag and the peek are aria-hidden: the slider says what they show.',
    ],
  },
  tokens: [
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-inverse',
    '--pu-ground-raised',
    '--pu-timeline-inset',
    '--pu-timeline-ruler',
    '--pu-timeline-peek',
    '--pu-timeline-peek-ruler',
  ],
  doDont: [
    { do: 'Draw the picture from onTimeInput and the clock by writing styles.', dont: 'Put the time in React state on every frame.' },
    { do: 'Keep the peek where the pointer is, to the pixel.', dont: 'Smooth or ease the playhead toward the pointer.' },
  ],
  size: 647,
};
