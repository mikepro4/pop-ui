import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Minimap',
  family: 'time',
  release: '0.4',
  entry: '/draft',
  exports: [
    'Minimap',
    'MinimapSpan',
    'MinimapProps',
  ],
  purpose: 'The whole length at once, at its true scale, with the part in view drawn as a window over it and the moment as a line: drag the window, or press anywhere to bring the view there. In a Timeline it shows the bars as threads in their hues; in a ScenesView the film’s scenes in the tones of their acts; anywhere else, the spans you give it.',
  anatomy: [
    { part: 'Map', measure: '20 px tall, as wide as the lanes: over the ruler in a Timeline, under the strip in a ScenesView (over it under a finger); a 10 px band of the well, radius 3, in the middle of its 20 px target', note: 'Touch: 44 px to the touch, the band 12 px' },
    { part: 'Spans', measure: 'Scenes: each as wide as it lasts (true scale, no least width), 8 px tall, 1 px of the ground between, the ink at 22% and 12% by alternate act, the open one the accent. Bars: threads 1.5 px tall, 1.5 px apart while they are few, in their kind hue at 70%, on at most 8 rows (the rest in the last)', note: 'A scene too short to be seen is drawn with its neighbour; the open one is never under 2 px' },
    { part: 'Window', measure: 'The part in view: an even 1.5 px ring of the ink at 75% inside, radius 4, at least 6 px wide; inside it the ink at 6%' },
    { part: 'Playhead', measure: '1 px of ink 1, 5 px beyond the band above and below; none without a time or a clock' },
    { part: 'Dim', measure: 'Spans left out by Find, hidden bars, and those named in `dim`, at 30%' },
  ],
  api: `import type { JSX } from 'react';
// TimeClock: see Time model.

/** The whole length at its true scale, with a window over the part in view: in a Timeline over the ruler, in a ScenesView by its strip. */
export const Minimap: ((props: MinimapProps) => JSX.Element | null) & {
  timelinePlace: TimelinePlace;
};

/**
 * A span drawn on the map, in seconds: a scene, or a bar as a thread on its row. Spans with no \`row\` are the parts of
 * one band, in their order; \`group\` is what several of them are in together (an act), drawn in one tone.
 */
export type MinimapSpan = {
  id: string;
  from: number;
  to: number;
  hue?: KindSlot | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  row?: number;
  group?: number;
};

export type MinimapProps = {
  /** What the length holds: read from the Timeline's bars or the ScenesView's scenes, unless given here. */
  spans?: readonly MinimapSpan[];
  /** Outside a Timeline and a ScenesView: how long the whole is, in seconds. */
  length?: number;
  /** There too: the part in view, in seconds, and what moves it (never a step of history). */
  view?: {
    from: number;
    to: number;
  };
  onView?(from: number): void;
  /** There too: the moment, and a player's clock. Neither, no line. */
  time?: number;
  clock?: TimeClock;
  /** The span in the accent: the scene that is open. */
  open?: string;
  /** Spans drawn at 30%: what Find leaves out. */
  dim?: readonly string[];
  /**
   * When it is drawn: 'zoomed', only while the view shows less than the whole (in a Timeline, the default); 'long',
   * then too, and always for a film of more than 12 scenes (in a ScenesView, the default); 'always' (elsewhere).
   */
  show?: 'zoomed' | 'long' | 'always';
  /** Its accessible name. */
  label?: string;
};

// Not exported: what the types above are made of.

/**
 * Where the Timeline draws a part given to it as a child: a part says so on its component (\`timelinePlace\`), so the
 * Timeline imports none of them, and a component of yours that draws one says the same. With none it is drawn after
 * everything else.
 * \`moments\`: on the ruler's row beneath the playhead's flag, through the lanes under the rows, and over them (markers,
 * the span that loops, beats); one instance in each place (PlaceContext says which), and one that draws nothing while
 * there is no ruler to stand on, so its acts and its keys go on.
 * \`view\`: in place of the ruler and the rows (the scenes of a film).
 * \`rows\`: in place of the rows alone, under the ruler and the playhead and at the lanes' zoom (the curves of the values).
 * At a desk only: under a finger the rows stay.
 * \`over\`: over the ruler, beside the names and as wide as the lanes, while there are lanes (a map of the whole of them).
 */
type TimelinePlace = 'moments' | 'view' | 'rows' | 'over';

type KindSlot = '1' | '2' | '3' | '4' | '5' | '6' | '7' | 'group';`,
  example: `function Zoomed({ rows }: { rows: readonly TimelineRow[] }) {
  const [time, setTime] = useState(0);
  const [zoom, setZoom] = useState(4);
  return (
    <Timeline length={12} fps={24} time={time} onTime={setTime} rows={rows} zoom={zoom} onZoom={setZoom}>
      <Timeline.Ruler />
      <Timeline.Playhead />
      <Minimap />
    </Timeline>
  );
}`,
  contract: [
    'The map is the whole length at true scale; the window is the part in view, painted outside React by two custom properties, at most once a frame as the view scrolls or zooms.',
    'A press inside the window and a drag moves the view by the travel (relative: nothing jumps); a press outside the window first brings the window’s middle under the pointer, then drags. The pointer is divided by the scale the map is drawn at, as everywhere in the time family.',
    'Moving the view is never a step of history. A mouse or a pen never moves the playhead here; a finger holds the moment, and the view goes with it: a scrub, with its onTime at the end.',
    'Inside a Timeline it reads the bars, inside a ScenesView the scenes with their acts as groups, and moves that view; outside, it takes spans, length, view and time, and tells onView.',
    'A pinch over the map, or ⌘ with the wheel, zooms the view about what is under it; two fingers sideways move the view.',
    'show says when it is drawn: “zoomed” only while the view shows less than the whole (the default in a Timeline), “long” then and for a film of more than 12 scenes (the default in a ScenesView), “always” (the default elsewhere).',
    'Never: renders React per frame of a drag or of play; hides the whole length behind a scroll of its own.',
  ],
  states: [
    { state: 'rest', shows: 'The spans at their tones, the window ringed, the playhead.' },
    { state: 'hover', shows: 'The window’s inside one step up (the ink at 10%); the cursor grab over the window, the arrow elsewhere.' },
    { state: 'dragging', shows: 'The window and the lanes follow the pointer at once; the cursor grabbing.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring round the band.' },
    { state: 'disabled', shows: 'With the whole in view and show “always” (or a film of more than 12 scenes): the window a quiet 1 px line round all of it. A mouse drags nothing, no key moves it and the tab order leaves it out.' },
  ],
  keys: [
    { keys: '← →', does: 'With the map focused, while the view shows a part of the length: moves the view by a tenth of its width (⇧ by a whole width).' },
    { keys: 'Home', does: 'The view to the start.' },
    { keys: 'End', does: 'The view to the end.' },
    { keys: '↵', does: 'The playhead to the middle of the view.' },
    { keys: 'Esc', does: 'During a drag: the view, and under a finger the moment, back to where they were.' },
  ],
  pointer: [
    'Drag the window: the view follows by the travel.',
    'Press outside the window: the view’s middle comes under the pointer, then it drags.',
    'Pinch or ⌘ with the wheel over it: zoom about what is under the pointer; two fingers sideways: the view.',
    'Right click: in a Timeline, the ruler’s menu; elsewhere none, and never the browser’s.',
  ],
  touch: [
    '44 px to the touch with a 12 px band; in a ScenesView it stands over the strip, whose scenes are at least 44 px wide, so the whole film is in reach of one press. The scenes of an act are drawn joined, 2 px from the next act’s.',
    'A press puts the moment under the finger and brings the view there; a drag follows it. No drag starts in the outer 16 px of the screen’s sides.',
  ],
  a11y: {
    role: 'slider (the APG Slider pattern) whose value is the view’s start.',
    name: '`label`, default messages.scenes.wholeLength (“The whole length: press or drag to move the view”).',
    says: 'messages.scenes.showing(from, to, length) through aria-valuetext once the view has stood still for 180 ms: “Showing 1:12 to 1:40 of 2:57”.',
    notes: [
      'aria-valuemin 0, aria-valuemax the last moment the view can start at.',
      'With the whole in view it is aria-disabled and out of the tab order.',
      'The spans are decoration (aria-hidden): the scenes and rows are read in their own views.',
    ],
  },
  tokens: [
    '--pu-well',
    '--pu-ground-panel',
    '--pu-accent',
    '--pu-ink-1',
    '--pu-kind-*',
    '--pu-focus-ring',
    '--pu-minimap-height',
    '--pu-minimap-band',
    '--pu-minimap-window',
    '--pu-minimap-tone-a',
    '--pu-minimap-tone-b',
    '--pu-minimap-from',
    '--pu-minimap-width',
    '--pu-minimap-margin',
    '--pu-minimap-at',
  ],
  doDont: [
    { do: 'Show the whole length at true scale, the window over it.', dont: 'Scale the map by the strip’s least widths: the map is where the true proportions are read.' },
    { do: 'Ring the window evenly all round.', dont: 'Mark the window with a bar under it or along one side.' },
  ],
  size: 12232,
};
