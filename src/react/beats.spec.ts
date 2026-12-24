import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Beats',
  family: 'time',
  release: '0.4',
  entry: '/draft',
  exports: [
    'Beats',
    'Tempo',
    'Beat',
    'beatsIn',
    'nearestBeat',
    'offBeat',
    'BeatsProps',
  ],
  purpose: 'A tempo’s beats on the timeline: faint ticks on the ruler, a taller one each bar, a faint grid through the lanes, and snapping to them for keys, bars, the playhead and cuts; each cut between scenes is set against its nearest beat, on it or so many frames off. The mathematics is in pop-ui/time.',
  anatomy: [
    { part: 'Ruler ticks', measure: 'A tick a beat at the ruler’s foot, 1 px wide and 5 px tall, the ink at 16%; a bar’s first beat 9 px tall, the ink at 40%; “bar 3” in 10 px ink 3 when a bar is 72 px wide or more, before its tick (after it where there is less than 36 px)' },
    { part: 'Lane grid', measure: 'Through every lane: a 1 px line a beat, the ink at 4%, and a bar’s line at 9%; a repeating paint of the lanes, never elements', note: 'Where a beat is under 6 px wide only the bars’ lines are left, every one, or every second, fourth, eighth, so that they stand at least 24 px apart; the ruler’s ticks thin the same way' },
    { part: 'Cut against the beat', measure: 'On the ruler: a 2 px mark at each cut (radius 1) with a 5 px dot beside it: the success colour and a filled dot on the beat (within a frame), the warning colour and a hollow dot off it' },
  ],
  api: `import type { JSX } from 'react';

/** Inside a Timeline only. */
export const Beats: (props: BeatsProps) => JSX.Element | null;

/** A tempo: beats a minute, where beat 1 falls (seconds; default 0), and beats to a bar (default 4). */
export type Tempo = {
  bpm: number;
  first?: number;
  perBar?: number;
};

/** A beat: its moment, its number (1 at \`first\`, 0 and below before it), and whether it opens a bar. */
export type Beat = {
  t: number;
  n: number;
  bar: boolean;
};

/** The beats inside [from, to], in seconds. A tempo that is no tempo has none. */
export function beatsIn(from: number, to: number, tempo: Tempo): Beat[];

/** The moment of the beat nearest \`t\`; NaN when the tempo has none. For the nearest bar, ask with the bar's own rate. */
export function nearestBeat(t: number, tempo: Tempo): number;

/**
 * How far a moment is from its nearest beat, in whole frames of \`fps\`: positive after it, negative before it, 0 on it.
 * A beat seldom falls on a frame: up to half a frame either way, where no frame is nearer to it, is on the beat.
 */
export function offBeat(t: number, tempo: Tempo, fps: number): number;

export type BeatsProps = {
  /** Beats a minute, where beat 1 falls (seconds of the film) and beats to a bar. Left out, the Timeline's \`tempo\`. */
  tempo?: Tempo;
  /** Where this timeline's 0 falls in the film, in seconds (a scene's start), so beats keep the film's numbers. Default 0. */
  offset?: number;
  /** The faint grid through the lanes. Default true. */
  lanes?: boolean;
  /** What is dragged, the scrubbed playhead too, holds within 6 px to the cuts and to the beats, \`bars\` to the first beat
   *  of each bar only: to those of them that have room to be drawn. Default true. */
  snap?: boolean | 'bars';
  /** Moments of this timeline set against the beat on the ruler: a scene's cut in and its cut out. */
  cuts?: readonly {
    t: number;
    label: string;
  }[];
};`,
  example: `function OnTheBeat({ rows, sceneStart, length }: { rows: readonly TimelineRow[]; sceneStart: number; length: number }) {
  const [time, setTime] = useState(0);
  const tempo: Tempo = { bpm: 128, first: 0.12 };
  return (
    <Timeline length={length} fps={24} tempo={128} time={time} onTime={setTime} rows={rows}>
      <Timeline.Ruler />
      <Timeline.Playhead />
      <Beats tempo={tempo} offset={sceneStart}
        cuts={[{ t: 0, label: 'The cut into this scene' }, { t: length, label: 'The cut out of it' }]} />
    </Timeline>
  );
}`,
  contract: [
    'beatsIn gives every beat first + k × 60 ÷ bpm inside the span (k a whole number, negative before the first beat), its number k + 1 and bar true when k is a multiple of perBar; a moment within 1e-6 s of the span’s end is in it.',
    'offBeat rounds (t − nearest beat) × fps to whole frames: 0 is on the beat; a cut is drawn on the beat when its offBeat is 0.',
    'With snapping on, a dragged key, bar, marker, end of the loop and the scrubbed playhead hold to a beat and to the `cuts` within 6 px (to bars only with snap “bars”), and land on the frame nearest it; ⌃ frees one drag; the guide is drawn while it holds. Only a line that is drawn holds.',
    'The lane grid is one repeating paint of the lanes, written by its step, its phase and how many beats its bars’ lines are apart, so a thousand beats cost no element.',
    'Without `tempo` it takes the Timeline’s, with its first beat at 0 and four to a bar; the Ruler then draws these beats in place of its own.',
    'Beats are drawn and snapped to; finding a tempo in a sound is the consumer’s.',
    'Never: the key colour or a hue of its own for beats (the ink at low strength, success and warning for on and off).',
  ],
  states: [
    { state: 'rest', shows: 'Ticks on the ruler, the grid faint in the lanes, the cuts’ marks in the success or the warning colour.' },
    { state: 'dragging', shows: 'A drag that holds to a beat draws the snap guide through the lanes; the tag says “on the beat”.' },
    { state: 'disabled', shows: 'snap false: beats drawn, nothing held to them.' },
  ],
  keys: [
    { keys: '—', does: 'None of its own: the Timeline’s keys move by frames.' },
  ],
  pointer: [
    'Rest on a cut’s mark: its label and how far it is from the beat (“The cut into this scene, 2 frames after the beat”). A press on it scrubs from there, as on the ruler.',
    'Drags are held by beats within 6 px; ⌃ Drag frees.',
  ],
  touch: [
    'The same: ticks and grid at the same sizes (they are read, not pressed); snapping by the same 6 px measured in the timeline’s own pixels.',
  ],
  a11y: {
    role: 'The ticks and the grid have none; each cut’s mark is an img.',
    name: 'A cut’s label with its place: “The cut into this scene, 2 frames after the beat” (messages.moments.cutAt).',
    says: 'A moment that stands on a beat says “on the beat” after its time: the ruler’s value, and where a drag came to.',
    notes: [
      'Colour is never the only sign: the dot is filled or hollow, and the words say on or off the beat.',
    ],
  },
  tokens: [
    '--pu-success',
    '--pu-warning',
    '--pu-ink-3',
    '--pu-timeline-beat',
    '--pu-timeline-snap',
    '--pu-beats-line',
    '--pu-beats-bar',
    '--pu-beats-tick-bar',
    '--pu-beats-dot',
    '--pu-beats-step',
    '--pu-beats-phase',
    '--pu-beats-bars',
    '--pu-beats-tick',
  ],
  doDont: [
    { do: 'Pass the film’s tempo and the scene’s start as offset, so beats keep the film’s numbers in every scene.', dont: 'Restart the beats at each scene’s 0: a scene cut off the beat would look on it.' },
    { do: 'Say on and off the beat by a dot and the words.', dont: 'Underline a rounded chip to say it.' },
  ],
  size: 35313,
};
