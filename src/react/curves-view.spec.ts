import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'CurvesView',
  family: 'time',
  release: '0.4',
  entry: '/draft',
  exports: [
    'CurvesView',
    'CurvesViewProps',
  ],
  purpose: 'The curves of a timeline’s values, in the place of its rows: the CurveEditor drawn in the timeline’s own lanes, under its ruler and its playhead, so a key stands at the same place in both views and one zoom and one scroll serve them. The values are listed in the column of names, each with what it is at the playhead.',
  anatomy: [
    { part: 'Names’ column', measure: 'As wide as the timeline’s names: Value and Speed with the library’s button, the tools (24 px: Easy ease, Linear, Hold, Flatten, Joined, Copy easing, Paste easing), then the values in rows of 28 px, each with its eye, its tint, its name and its value at the playhead' },
    { part: 'Library', measure: '236 px of the lanes at their start, while it is open and the graph keeps 280 px' },
    { part: 'Graph', measure: 'The lanes under the ruler and the playhead: 12 px in at both ends, 18 px of room above and below the curves', note: 'In a timeline that is as tall as what it holds, 240 px' },
    { part: 'Foot', measure: 'Under the graph: the segment in hand, its easing and its numbers' },
    { part: 'Folded', measure: 'Under 196 px of height (--pu-curvesview-fold) the values, the library and the foot go, one line says so, and the graph has all of the height' },
    { part: 'Empty', measure: 'The value in hand has no keys: how to add one, in the middle of what is seen of the lanes' },
  ],
  api: `import type { JSX, ReactNode } from 'react';
// CurveEditorProps: see CurveEditor.

/** What a dragged key holds to is the Timeline's to say, by its one rule and its one switch (\`snapping\`). */
export type CurvesViewProps = Omit<CurveEditorProps, 'length' | 'fps' | 'time' | 'clock' | 'zoom' | 'onZoom' | 'snap' | 'ref'> & {
  /** Below this height, in pixels, the list, the foot and the docked library fold. Default 196 (--pu-curvesview-fold). */
  foldBelow?: number;
  /** What the graph says when the value in hand has no keys. Default: that it has none, and how to add one. */
  empty?: ReactNode;
};

/** The curves of a Timeline's values, in place of its rows. Inside a Timeline only; under a finger it draws nothing. */
export const CurvesView: ((props: CurvesViewProps) => JSX.Element | null) & {
  timelinePlace: TimelinePlace;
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
type TimelinePlace = 'moments' | 'view' | 'rows' | 'over';`,
  example: `function Curves({ start }: { start: readonly CurveTrack[] }) {
  const [tracks, setTracks] = useState(start);
  const [time, setTime] = useState(0);
  const history = useHistory({ keys: true });
  const apply = (moves: readonly KeyMove[]) => setTracks((now) => applyMoves(now, moves));
  return (
    <Timeline length={2.4} fps={24} time={time} onTime={setTime} rows={[]}>
      <Timeline.Playhead />
      <CurvesView tracks={tracks} onInput={apply} onCancel={apply}
        onCommit={(c) => { apply(c.value); history.record(c, apply); }} />
    </Timeline>
  );
}`,
  contract: [
    'Given to a Timeline as its child, it takes the place of the rows in the commit that brings it, and the rows are back in the one that takes it away; the head, the ruler, the playhead and a line of your own under the rows stay. Outside a Timeline it draws nothing.',
    'Its drawing, its gestures and its keys are CurveEditor’s: every change is a list of KeyMoves, onInput as a hand goes, one onCommit at the end, onCancel on Esc or a lost pointer.',
    'The length, the frames a second, the moment, the clock, the zoom and the scroll are the Timeline’s, and so is what a dragged key lands on: one rule and one switch (snapping) for the rows and the curves.',
    'A key stands where the rows put it, at every zoom. A change of view leaves the playhead where it was on the screen, and the keyboard goes with it to the same key.',
    'The library is docked while it leaves the graph 280 px of the lanes; where it does not, it is not drawn, and it returns with the room. An easing rested on in it is an input, leaving it a cancel, a press the commit.',
    'What was in hand, shown, hidden and open waits for the view’s return.',
    'Never: scrolls up or down; renders React for a move of the hand, a scroll or a zoom; draws the curve of another value where the one in hand has no keys.',
  ],
  states: [
    { state: 'rest', shows: 'The value in hand with its keys, the others faint, the segment in hand with its handles; each value’s number at the playhead beside its name.' },
    { state: 'dragging', shows: 'The key or handle under the pointer, however the lanes are zoomed or scrolled meanwhile, and the timeline’s guide on what it lands on.' },
    { state: 'playing', shows: 'The numbers beside the names follow the moment, their figures all of one width.' },
    { state: 'folded', shows: 'One line in the values’ place: what is folded and, where the timeline’s top edge can be dragged, how to see it.' },
    { state: 'empty', shows: '“No keyframes: press K on Opacity to add one”, or your own words (empty).' },
    { state: 'loading', shows: 'The graph’s lines and a still curve, with nothing to press; the timeline’s head works.' },
  ],
  keys: [
    { keys: 'K', does: 'With focus anywhere in the view but in a field, as every key here: a key on the value in hand at the playhead’s frame; where there is one, it goes.' },
    { keys: '← →', does: 'The chosen keys a frame (⇧ ten); with none chosen, the playhead. On a handle: its time by 0.01 (⇧ 0.1, ⌥ 0.001).' },
    { keys: '↑ ↓', does: 'The chosen keys’ value by a step of their unit (⇧ ten, ⌥ a tenth). On a handle: its value by 0.01 (⇧ 0.1, ⌥ 0.001). In the list: the value before or after.' },
    { keys: '⌫', does: 'Delete the chosen keys, one commit; the keyboard goes on from the key after them.' },
    { keys: ', .', does: 'The key before, the key after.' },
    { keys: '⌘ A', does: 'Choose every key of the value in hand.' },
    { keys: '↵', does: 'On a key: choose it (⇧ adds it or takes it away).' },
    { keys: 'Space', does: 'On a key: choose it, as ↵.' },
    { keys: 'F9', does: 'Easy ease on the chosen keys, or on the key in hand.' },
    { keys: '⇧ F9', does: 'Ease in.' },
    { keys: '⇧ ⌘ F9', does: 'Ease out.' },
    { keys: 'H', does: 'Hold; again, back to what they were.' },
    { keys: '[ ]', does: 'A step softer, a step stronger.' },
    { keys: '⌃ ⌘ C', does: 'Copy the easing of the segment in hand.' },
    { keys: '⌃ ⌘ V', does: 'Paste an easing onto the chosen keys.' },
    { keys: '⇧ 1', does: 'Fit the lanes.' },
    { keys: '⇧ 3', does: 'The speed graph; again, the value graph.' },
    { keys: 'E', does: 'Show the docked library, the keyboard in its find field; again, hide it.' },
    { keys: 'Esc', does: 'During a drag, or while an arrow is held: cancel. Otherwise put back an easing being tried, then choose no key.' },
    { keys: '⇧ F10', does: 'The menu of the key in hand, or of the graph.' },
  ],
  pointer: [
    'A key: press chooses it (⇧ Click adds it or takes it away); drag moves its time and value, ⇧ held the value only; ⌃ frees it from what it lands on; ⌥ Click joins or breaks it.',
    'A handle: drag bends the segment, as in CurveEditor.',
    'Pinch or ⌘ with the wheel: zoom the lanes about the fingers; two fingers sideways: along time.',
    'Right click: the menu of the key or of the graph, never the browser’s.',
  ],
  touch: [
    'Nothing of it is drawn: the timeline keeps its rows.',
  ],
  a11y: {
    role: 'A group in the timeline’s own: its keys buttons, its handles sliders, its values a listbox.',
    name: '`label`, default “Curves”.',
    says: 'What was done, in a polite live region, and written in the foot’s line, or folded in the line that stands there.',
    notes: ['It is drawn on a server as it is on the page.'],
  },
  tokens: [
    '--pu-curvesview-fold',
    '--pu-ground-panel',
    '--pu-hairline',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-line',
    '--pu-timeline-dock',
    '--pu-timeline-names',
    '--pu-type-sm',
  ],
  doDont: [
    { do: 'Switch between the rows and the curves by drawing it or not, as a child of one Timeline.', dont: 'Put a CurveEditor under a Timeline and keep two zooms and two moments in step.' },
    { do: 'Give the rows and the curves the same keys, by the same ids.', dont: 'Give it a length or a zoom of its own: those are the Timeline’s.' },
  ],
  size: 85700,
};
