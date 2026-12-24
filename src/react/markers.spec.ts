import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Markers and work area',
  family: 'time',
  release: '0.4',
  entry: '/draft',
  exports: [
    'Markers',
    'Marker',
    'WorkArea',
    'MarkersProps',
    'MarkersActs',
    'MarkerField',
    'MOMENTS_MESSAGES',
    'MomentsMessages',
  ],
  purpose: 'Named moments on the ruler, each a flag with its name and a line through the lanes, that keys and bars snap to; and the work area, the span that plays and loops, drawn as a band on the ruler with a grip at each end and the rest of the lanes shaded. M adds a marker at the playhead; B and N set where the loop starts and ends.',
  anatomy: [
    { part: 'Flag', measure: 'On the ruler: a 1.5 px line in the marker’s hue at its moment, and a tab against it, 2 px from the top and 14 px tall, up to 160 px wide: the name in 10 px weight 550, in the hue at 60% mixed with the ink, on the hue at 22% over the panel; its corners against the line square, the far ones radius 4', note: 'Without a hue: ink 2 and the well. With less than 34 px to the next flag it is a mark of its hue, 7 × 10 px, and its name is in the tooltip; near the end of the lanes the tab stands before its line' },
    { part: 'Line in the lanes', measure: '1 px of the hue at 38% through every lane, under keys and bars, never over the name column; 60% once it is chosen' },
    { part: 'Long marker', measure: 'A marker with a length: a band of the hue at 12% across its span on the ruler, and at its end a grip of 5 × 12 px when it can be changed' },
    { part: 'Work area', measure: 'On the ruler: a band of the ink at 4.5% from its start to its end with a straight 2 px foot at 32%; outside each end a grip, 5 × 12 px, ink 2, radius 2 on its top corners, ew-resize. In the lanes: what is outside it shaded, black at 28% (in light, the ink at 8%)' },
    { part: 'Popover', measure: '248 px: Name (a TextField, its text chosen on opening), At (a ValueRow in seconds, step a frame), Long (seconds, 0 a moment), Colour (eight round swatches of 20 px, 8 apart: None and the seven kind hues), the bin in its head' },
    { part: 'Touch', measure: 'A flag is reached 44 px wide and 16 px under the ruler, over an empty lane; a grip 28 px wide, drawn 6 × 20. Swatches of 44 px, four across' },
  ],
  api: `import type { JSX, Ref } from 'react';
// KindHue: see Timeline.
// Commit: see useValue.

/** Inside a Timeline only, one to a Timeline: flags on its ruler, lines through its lanes, the span that loops and the
 *  shade over what is outside it. */
export const Markers: (props: MarkersProps) => JSX.Element | null;

/** A named moment; \`long\` gives it a span. Its colour is one of the seven kind hues, or none. */
export type Marker = {
  id: string;
  t: number;
  name: string;
  long?: number;
  hue?: Exclude<KindHue, 'group'>;
};

/** The span that plays and loops, in seconds. */
export type WorkArea = {
  from: number;
  to: number;
};

export type MarkersProps = {
  markers: readonly Marker[];
  onMarkersInput?(markers: readonly Marker[], gesture: string): void;
  /** Given: markers can be added, moved, named, coloured and deleted. Left out: they are drawn and held to only. */
  onMarkersCommit?(c: Commit<readonly Marker[]>): void;
  onMarkersCancel?(from: readonly Marker[], gesture: string): void;
  /** The span that plays and loops; null or left out: the whole length. Playing it is your player's (createClock's \`setRange\`). */
  workArea?: WorkArea | null;
  onWorkAreaInput?(area: WorkArea | null, gesture: string): void;
  /** Given: its grips drag, and its ends can be set at the playhead and cleared. */
  onWorkAreaCommit?(c: Commit<WorkArea | null>): void;
  onWorkAreaCancel?(from: WorkArea | null, gesture: string): void;
  /** Ids for new markers. Default crypto.randomUUID. */
  newId?(): string;
  /** What is dragged, the scrubbed playhead too, holds to the markers and to the span's ends within 6 px. Default true. */
  snap?: boolean;
  /** Its acts, for keys and buttons outside the Timeline. */
  ref?: Ref<MarkersActs>;
};

/**
 * What an application calls for keys or buttons of its own (POP UI binds no key on the page: M, B and N are heard inside
 * the Timeline only; bind them with \`useKeys\` to have them anywhere: what the Timeline has heard is not heard again).
 * Each is one commit, and does nothing without the commit it needs. \`t\` is left out for the playhead.
 *
 * While the Timeline draws no lane (it is folded, or a view stands in the rows' place) nothing of the markers is seen:
 * their keys are the page's, the menu has none of their lines, and what is asked for here is done all the same.
 */
export type MarkersActs = {
  /** Adds a marker, chooses it and opens its popover at its name. While it plays (the \`playing\` of the Timeline's clock,
   *  or of the Transport in it) nothing opens: who sets markers to the beat would type the next M into the name. */
  add(t?: number): void;
  /** Opens a marker's popover, at one of its fields. */
  edit(id: string, field?: MarkerField): void;
  remove(id: string): void;
  /** The span that loops begins here, or ends here; the other end stays (that of the whole length, when there is none). */
  loopFrom(t?: number): void;
  loopTo(t?: number): void;
  clearLoop(): void;
};

/** The field a popover opens at. */
export type MarkerField = 'name' | 'time' | 'long' | 'hue';

export const MOMENTS_MESSAGES: MomentsMessages;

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
};`,
  example: `function Marked({ rows }: { rows: readonly TimelineRow[] }) {
  const [time, setTime] = useState(0);
  const [markers, setMarkers] = useState<readonly Marker[]>([{ id: 'm1', t: 0.9, name: 'Lands', hue: 4 }]);
  const [area, setArea] = useState<WorkArea | null>({ from: 0.4, to: 2.6 });
  const history = useHistory({ keys: true });
  return (
    <Timeline length={3} fps={24} time={time} onTime={setTime} rows={rows}>
      <Timeline.Ruler />
      <Timeline.Playhead />
      <Markers markers={markers} onMarkersInput={setMarkers} onMarkersCancel={(from) => setMarkers(from)}
        onMarkersCommit={(c) => { setMarkers(c.value); history.record(c, setMarkers); }}
        workArea={area} onWorkAreaInput={setArea} onWorkAreaCancel={(from) => setArea(from)}
        onWorkAreaCommit={(c) => { setArea(c.value); history.record(c, setArea); }} />
    </Timeline>
  );
}`,
  contract: [
    'M adds a marker at the playhead, snapped to a frame, named messages.moments.markerNamed(n) (“Marker 3”), with no hue; its popover opens with the name chosen, so typing names it. One commit (label messages.moments.addMarker). While the Timeline plays it is only added and chosen.',
    'A flag dragged (3 px of slop; 8 for a finger, and only a chosen one) moves its marker on frames, snapping within 6 px to the playhead, keys, bars’ ends, other markers and the ends of the loop (⌃ frees it); onMarkersInput each frame, one onMarkersCommit on release (label messages.moments.moveMarker); Esc cancels. A press without travel chooses the marker and moves the playhead to it.',
    'A double press on a flag, or ↵ on one in focus, opens its popover: each field commits as it changes (Name, At, Long, Colour); ↵ in the name keeps it and closes. ⌫ with a marker chosen deletes it, one commit; where keys are chosen too, only with the marker in focus.',
    'Markers and the ends of the loop are snap targets for every drag of the Timeline (keys, bars, the scrubbed playhead) within 6 px, unless snap is false.',
    'The work area: B sets its start at the playhead, N its end (each keeping the other end, or that of the whole length when there is none; turned about if they cross; one commit each, never under a frame). Its grips drag its ends on frames, its foot, the lowest 8 px of the band, drags the whole; a press on the rest of the band scrubs. Clear the loop range sets it to null.',
    'The work area is data: your player loops it (with createClock: setRange). The Transport’s loop button only calls your onLoop.',
    'A marker’s colour is one of the seven kind hues, or none: the chrome keeps its rationed colours.',
    'Lines through the lanes pass under keys, bars and the name column. The playhead’s flag stays on top of the markers’, and a name under it steps aside.',
    'Its acts (ref: add, edit, remove, loopFrom, loopTo, clearLoop) do the same from buttons and keys of your own; each is one commit, and does nothing without the commit it needs.',
    'Never: a marker told by its name (ids tell markers apart); a React render per frame of a drag.',
  ],
  states: [
    { state: 'rest', shows: 'Flags with their names in the ruler, lines faint through the lanes; the work area’s band and grips, the lanes outside shaded.' },
    { state: 'hover', shows: 'A flag’s tab one step brighter (the hue at 30%), the arrow; a grip in ink 1; after 350 ms the tooltip, with At and Long.' },
    { state: 'pressed', shows: 'A flag is chosen on the press, a finger’s as it lifts: its tab the hue at 38%, its line at 60%.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring round the flag’s tab or the grip.' },
    { state: 'dragging', shows: 'The flag or grip under the pointer, the time in an accent tag, the snap guide while it holds.' },
    { state: 'disabled', shows: 'Without onMarkersCommit flags are not moved, named or deleted, and M is left to the page; without onWorkAreaCommit the same holds of the span, B and N. Their menu lines are left out; a press on a flag still chooses it and moves the playhead there.' },
  ],
  keys: [
    { keys: 'M', does: 'With focus anywhere in the Timeline: a marker at the playhead; its popover opens with the name chosen.' },
    { keys: 'B', does: 'The same way, Loop from here: the work area starts at the playhead.' },
    { keys: 'N', does: 'Loop to here: the work area ends at the playhead.' },
    { keys: '↵', does: 'On a flag: its popover. On a grip or a long marker’s end: chooses it and moves the playhead there. In the popover’s name: keeps it and closes.' },
    { keys: 'Space', does: 'On a flag or a grip: chooses it and moves the playhead there; on a flag already chosen, its popover.' },
    { keys: '⌫', does: 'Delete the chosen marker (⌦ too); in its place the next flag has the focus.' },
    { keys: '← →', does: 'On a flag, a grip, a long marker’s end or the span’s foot: a frame (⇧ ten), one commit when the key is let go, however long it was held.' },
    { keys: '↑ ↓', does: 'On a flag: the marker before or after. On a grip, an end or the foot: a frame on or back (⇧ ten).' },
    { keys: 'PgUp PgDn', does: 'On a grip, an end or the foot: a second back or on.' },
    { keys: 'Home End', does: 'On a grip, an end or the foot: as far back, or as far on, as it goes.' },
    { keys: 'Esc', does: 'During a drag or a held arrow: cancel it. In the popover: close it, after its field has used its own Esc. Otherwise: choose none.' },
    { keys: '⇧ F10', does: 'On a flag: its menu: Rename, Colour, Long…, a separator, Delete marker.' },
  ],
  pointer: [
    'Drag a flag: move the marker on frames, snapping; ⌃ Drag frees it. Drag the end of a long one: its length.',
    'Double-click a flag: its popover. Press a flag: choose it and move the playhead to it.',
    'Drag a grip of the work area: its end; drag its foot: the whole span.',
    'Right click on the ruler: Add a marker here (M), Loop from here (B), Loop to here (N), Clear the loop range, then the ruler’s own lines. On a flag: its menu.',
  ],
  touch: [
    'A tap on a flag chooses it and moves the playhead there; a tap on a chosen one opens its popover as a sheet. A drag on what is chosen moves it, with the time in a loupe above the finger; a grip of the work area is dragged without being chosen first.',
    'A long press on a flag: its menu as a sheet of lines; Rename, Colour and Long… open the popover at that field, as a sheet with Delete marker at its foot.',
    'Add a marker here, Loop from here and Loop to here are lines of the ruler’s long-press sheet.',
  ],
  a11y: {
    role: 'The flags are a group (“Markers”) of buttons with one tab stop, each opening a dialog, the chosen one aria-current, with aria-describedby giving its time. The end of a long marker is a slider; so are the start, the end and the foot of the work area, in a group (“Loop range”). Where the work area cannot be changed it is an img named by its span.',
    name: 'A flag messages.moments.markerAt(name, seconds): “Lands, marker at 0.90 seconds”; the grips messages.moments.loopFrom, loopTo and moveLoop: “Loop from”, “Loop to”, “Move the loop range”.',
    says: 'After each commit its label and the new time (“Move marker, 1.25 seconds”), or what else it changed (“Rename marker, Lands”); the work area’s new span (“Loops from 0.40 to 2.60 seconds”). The ruler’s value says “at Lands” or “at the loop start” where the playhead rests on one.',
    notes: [
      'The hue is never the only sign: the name says which marker.',
    ],
  },
  tokens: [
    '--pu-ground-panel',
    '--pu-well',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-kind-*',
    '--pu-accent',
    '--pu-focus-ring',
    '--pu-timeline-ruler',
    '--pu-timeline-snap',
    '--pu-markers-line',
    '--pu-markers-tab',
    '--pu-markers-lane',
    '--pu-workarea-band',
    '--pu-workarea-foot',
    '--pu-workarea-shade',
    '--pu-workarea-grip',
    '--pu-markers-most',
    '--pu-markers-nub',
    '--pu-markers-tint',
    '--pu-markers-room',
    '--pu-markers-long',
    '--pu-markers-step',
    '--pu-markers-aside',
    '--pu-markers-mark',
    '--pu-markers-swatch',
    '--pu-markers-hues',
  ],
  doDont: [
    { do: 'Tell markers apart by id and name; colour them with the kind hues.', dont: 'Bring a red, a yellow of your own: the chrome’s colours are rationed.' },
    { do: 'Let the consumer’s player loop the work area.', dont: 'Expect the Timeline to play: it draws the span that plays.' },
  ],
  size: 75215,
};
