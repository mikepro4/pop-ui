import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'FoldStrip',
  family: 'time',
  release: '0.1',
  entry: '/draft',
  exports: [
    'FoldStrip',
    'StripSpan',
    'FoldStripProps',
  ],
  purpose: 'The timeline folded to its head: the transport stays in the middle and a strip of the whole length takes the place of snapping and zoom, its spans (scenes, sections) by length with the playhead on them: press to jump, drag to scrub. Under a finger it is the scrub of the play strip.',
  anatomy: [
    { part: 'Strip', measure: '20 px tall (24 comfortable), at least 120 px wide, taking the head’s end column between the transport and Fold' },
    { part: 'Spans', measure: 'Each as wide as it is long, 1 px in from its neighbours (2 px apart; two groups 4 px apart), radius 4, the ink at 8% (11% under the pointer)', note: 'Without spans, one span: the whole length' },
    { part: 'Open span', measure: 'The accent at 18% with an even 1.5 px accent ring inside' },
    { part: 'Playhead', measure: '2 px of ink 1, 4 px beyond the strip above and below, with a 1 px ring of black at 50%' },
    { part: 'Touch', measure: 'The play strip’s scrub: 44 px tall to the touch, the bar 6 px drawn, the knob 16 px (a true circle). The time beside it is the Transport’s' },
  ],
  api: `import type { JSX } from 'react';
// TimeClock: see Time model.

export function FoldStrip(props: FoldStripProps): JSX.Element;

/** A part of the length. Parts of one \`group\` (the scenes of an act) stand 2 px apart, two groups 4 px. */
export type StripSpan = {
  id: string;
  name: string;
  from: number;
  to: number;
  group?: string | number;
};

export type FoldStripProps = {
  /** Read from the Timeline inside one; required outside. */
  length?: number;
  time?: number;
  fps?: number;
  onTime?(t: number, how: 'scrub' | 'jump' | 'step' | 'key'): void;
  onTimeInput?(t: number): void;
  clock?: TimeClock;
  /** The parts of the length (scenes, sections); left out, one span. */
  spans?: readonly StripSpan[];
  /** The span that is open (ringed). */
  open?: string;
  /** A scrub that ends in another span. */
  onOpenSpan?(id: string): void;
  label?: string;
};`,
  example: `function Folded({ rows, scenes }: { rows: readonly TimelineRow[]; scenes: readonly StripSpan[] }) {
  const [folded, setFolded] = useState(true);
  const [time, setTime] = useState(0);
  const [open, setOpen] = useState(scenes[0]?.id ?? '');
  return (
    <Timeline length={12} fps={24} time={time} onTime={setTime} rows={rows} folded={folded} onFold={setFolded}
      strip={<Timeline.FoldStrip spans={scenes} open={open} onOpenSpan={setOpen} />} />
  );
}`,
  contract: [
    'A press jumps, as it lifts, to the moment under the pointer: onTime(t, "jump"). After 3 px of travel (8 for a finger) it is a scrub instead: the playhead moves by --pu-foldstrip-at once a frame outside React; onTimeInput each frame; onTime(t, "scrub") once on release, on a frame. With `open` given, a scrub released in another span calls onOpenSpan first.',
    'Esc during a scrub returns to where it was (onTimeInput of that moment, no onTime).',
    'Spans are drawn from the consumer’s data. A span’s name shows over the strip after a mouse has rested on it for 350 ms, and is said in the slider’s value while the moment is in it.',
    'Folding and unfolding never move the transport or the Fold button.',
    'Never: a scrub that renders React per move; a span under 0.4% of the length drawn as a sliver (it is left out, and its time is still there to press).',
  ],
  states: [
    { state: 'rest', shows: 'Spans at 8%, the open one ringed, the playhead.' },
    { state: 'hover', shows: 'The span under the pointer at 11%; its name over the strip after a rest of 350 ms.' },
    { state: 'scrubbing', shows: 'The playhead under the pointer; the clock in the transport counting.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring round the strip.' },
  ],
  keys: [
    { keys: '← →', does: 'With the strip focused: a frame back or on (⇧ ten).' },
    { keys: 'PgUp PgDn', does: 'A second back or on.' },
    { keys: 'Home', does: 'The start.' },
    { keys: 'End', does: 'The end.' },
    { keys: 'Esc', does: 'During a scrub: back to where it was.' },
  ],
  pointer: [
    'Press: jump. Drag: scrub. Rest on a span: its name.',
    'Right click: the ruler’s menu of the timeline it folds; standing alone it has no menu.',
  ],
  touch: [
    'One finger puts the moment under itself and follows exactly; a second finger held anywhere makes it ten times finer, and lifting it carries on from where it is, so nothing jumps.',
    'A 44 px target over the 6 px bar; no drag starts in the outer 16 px of the screen’s sides. A folded Timeline draws no second strip in its head: its transport has this one.',
  ],
  a11y: {
    role: 'slider (the APG Slider pattern).',
    name: '`label`, default messages.timeline.whereInTime (“Where in time: press to jump, drag to scrub”).',
    says: '“2.17 seconds of 12.00, part 2 of 6, Opening” through aria-valuetext when a scrub or a step ends; without spans, the time alone.',
  },
  tokens: [
    '--pu-accent',
    '--pu-accent-soft',
    '--pu-ink-1',
    '--pu-focus-ring',
    '--pu-foldstrip-height',
    '--pu-foldstrip-span',
    '--pu-foldstrip-span-hover',
    '--pu-foldstrip-at',
    '--pu-foldstrip-head-ring',
    '--pu-foldstrip-knob-shadow',
    '--pu-foldstrip-bar',
  ],
  doDont: [
    { do: 'Put the strip where snapping and zoom were, between the transport and Fold.', dont: 'Move the transport or Fold when the timeline folds.' },
    { do: 'Ring the open span evenly all round.', dont: 'Underline it or mark it by a line along one edge.' },
  ],
  size: 7145,
};
