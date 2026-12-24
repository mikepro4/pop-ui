import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Stops',
  family: 'colour',
  release: '0.5',
  entry: '/draft',
  exports: [
    'Stops',
    'ColourStop',
    'StopsProps',
    'orderStops',
    'addStop',
    'moveStop',
    'recolourStop',
    'removeStop',
    'evenStops',
    'fewerStops',
    'sampleStops',
    'stopsToCSS',
    'resolveStops',
  ],
  purpose: 'A gradient’s colours on a bar, each stop a swatch under it: added by a press where the colour should be, moved by a drag, recoloured by the picker, linked to a named colour, taken away by a drag off the lane. Opinionated so a gradient is smooth by default: mixed in OKLab, painted finely enough that no band shows, a new stop taking the colour the bar already shows there.',
  anatomy: [
    { part: 'Bar', measure: 'As wide as its place, 20 px tall (24 comfortable, touch 32), radius 6, painted with 33 colours of the sequence, evenly, and every stop’s own at its place; the swatches’ 1 px edge inside', note: 'A loop (`closes`) whose ends are one colour says so under the bar: “The first colour and the last are one”' },
    { part: 'Ticks', measure: 'Marks of other things over the bar (Lights’ tones): 6 px true circles on the bar’s middle, white with a dark ring; the chosen ringed in the accent' },
    { part: 'Lane', measure: '18 px tall under the bar (20 comfortable, touch 44), the stops’ swatches on it' },
    { part: 'Stop', measure: 'A 12 px squircle swatch (14 comfortable; touch 28 seen, 44 to hit) centred under its place, its colour with the edge ring; chosen: the 2 px ink ring; linked: the accent ring', note: 'Past 16 stops the ones not chosen are 4 × 8 px ticks' },
    { part: 'Edit row', measure: 'Under the lane for the chosen stop: ColourValue bare (the rest of the width), the place as a Value in % of 64 px at least, Remove (an IconButton) after a 6 px gap', note: 'Where there is no room for all, the colour has a line of its own' },
    { part: 'Menu button', measure: 'An IconButton (⋯) at the bar’s end, 4 px from it' },
    { part: 'Taking away', measure: 'A stop dragged 32 px or more under the lane (touch 60) or, by a mouse, off the bar over it, is drawn at 40% with a bin of 24 px at its place; released there it is taken away' },
  ],
  api: `import type { JSX, Ref } from 'react';
// Controlled: see Value.
// ValueEvents: see useValue.
// PaletteColour: see Palette.
// MenuEntry: see Menu.

/**
 * A gradient's colours on a bar, as wide as its place. In a \`ValueRow.Custom\`, give that row \`stacked\`: the bar and the chosen
 * colour's row then have its whole width, under the name.
 */
export function Stops(props: StopsProps): JSX.Element;

/** A stop: its place from 0 to 1, its colour (#rrggbb, or #rrggbbaa when not opaque), and the id of the named colour it
 *  follows. */
export type ColourStop = readonly [at: number, colour: string, link?: string];

export type StopsProps = Controlled<readonly ColourStop[]> & ValueEvents<readonly ColourStop[]> & {
  label: string;
  /** Most stops. Default 128. */
  max?: number;
  /** The sequence is read round a loop: its first and last are one colour, and a change of either changes both. One given
   *  with two that differ is closed by the first change of it. */
  closes?: boolean;
  /** Reads count colours of the sequence evenly, as the consumer's renderer does: the bar is painted with them (33; 1,001
   *  where a stop stands between those or two stand near one another), and "Copy as CSS" copies what it then shows.
   *  Default: mixed in OKLab, as sampleStops. */
  sample?(stops: readonly ColourStop[], count: number): readonly string[];
  /** The named colours a stop can follow; default the PaletteProvider's. */
  palette?: readonly PaletteColour[];
  /** Whether a stop's colour keeps an opacity. Default true; false for a renderer that has none. The bar mixes it as it
   *  mixes the colours, straight; a renderer that paints the stops as plain CSS weighs each colour by its opacity, and
   *  shows another picture where opacities differ: give it sampleStops' colours, or say \`sample\`. */
  alpha?: boolean;
  /** Marks of other things over the bar, at places from 0 to 1, each named to a reader. */
  ticks?: readonly {
    at: number;
    label: string;
    chosen?: boolean;
  }[];
  /** The chosen stop's place in the list, null for none. Left out, the part keeps it, the first to begin with. */
  selected?: number | null;
  /** Another stop is chosen, or the one chosen has another place in the list: after a change you make yourself (an undo, another
   *  person's edit) too, unless you change \`selected\` with it. */
  onSelect?(index: number | null): void;
  /** Its own menu in place of the one it has; false: none, and no button for it. */
  menu?: readonly MenuEntry[] | false;
  /** Several sequences that differ: the bar is empty, and any change sets them all. */
  mixed?: boolean;
  /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
  disabled?: boolean | string;
  loading?: boolean;
  ref?: Ref<HTMLDivElement>;
};

/** The sequence a list of stops is: in order, stretched to run from 0 to 1, no two in one place. One that is so already is
 *  handed back as it is. One colour alone fills the whole way; none is nothing, all the way. */
export function orderStops(stops: readonly ColourStop[]): readonly ColourStop[];

/** A stop of the colour the sequence shows there, so that nothing it shows changes; null when it has \`most\` already, or no
 *  room there. */
export function addStop(stops: readonly ColourStop[], at: number, most: number): {
  stops: readonly ColourStop[];
  index: number;
} | null;

/** A stop moved, never past a neighbour. The ends stay. */
export function moveStop(stops: readonly ColourStop[], index: number, to: number): readonly ColourStop[];

/** A stop's colour changed, and what it follows (left out: nothing). In a loop both ends are one colour. */
export function recolourStop(stops: readonly ColourStop[], index: number, colour: string, link?: string, closes?: boolean): readonly ColourStop[];

/**
 * A stop taken away; two always stay. Without an end, what is left is stretched to run the whole way again; and in a loop
 * the other end takes the new end's colour.
 */
export function removeStop(stops: readonly ColourStop[], index: number, closes?: boolean): readonly ColourStop[];

/** The same colours in the same order, evenly apart. */
export function evenStops(stops: readonly ColourStop[]): readonly ColourStop[];

/** Brought down to \`most\` stops, those that tell its shape best. */
export function fewerStops(stops: readonly ColourStop[], most: number): readonly ColourStop[];

/**
 * So many colours of a sequence, evenly from its first stop to its last, mixed in OKLab, the opacity straight. The stops
 * alone as a CSS gradient are another picture: a browser mixes them in sRGB, each colour weighed by its opacity. Paint with
 * these, or with stopsToCSS.
 */
export function sampleStops(stops: readonly ColourStop[], count: number): string[];

/**
 * The sequence as CSS, for any browser: a linear-gradient() to the right that shows what a bar of it shows. That is the mix
 * in OKLab, as the many colours the bar is painted with (the stops alone would be mixed in sRGB, another picture). Given
 * \`sample\`, as Stops is, it is what that renderer shows: as few plain stops as stay within two levels of it, 64 at most.
 */
export function stopsToCSS(stops: readonly ColourStop[], sample?: (stops: readonly ColourStop[], count: number) => readonly string[]): string;

/** Each stop with the colour it is drawn with: its named colour's of the moment while the palette has it, else its own. */
export function resolveStops(stops: readonly ColourStop[], palette: readonly {
  id: string;
  value: string;
}[]): readonly ColourStop[];`,
  example: `function Sequence({ start }: { start: LightsValue }) {
  const [lights, setLights] = useState(start);
  const history = useHistory({ keys: true });
  const withSequence = (stops: readonly ColourStop[]): LightsValue => ({ ...lights, sequence: stops.map(([at, colour]) => [at, colour] as const) });
  return (
    <Lights value={lights} onInput={setLights} onCancel={setLights}
      onCommit={(c) => { setLights(c.value); history.record(c, setLights); }}
      renderSequence={(sequence) => (
        <Stops label="Colours" value={sequence} alpha={false} onInput={(s) => setLights(withSequence(s))}
          onCancel={(s) => setLights(withSequence(s))}
          onCommit={(c) => { const next = withSequence(c.value); setLights(next); history.record({ ...c, value: next, from: withSequence(c.from) }, setLights); }} />
      )} />
  );
}`,
  contract: [
    'A sequence always runs the whole way: its first stop at 0 and its last at 1, in order, neighbours at least 0.001 apart (which reads as a hard edge); one given otherwise is put in order and stretched once on the way in (orderStops), and one already in order is never rewritten.',
    'Smooth by default: colours between stops are mixed in OKLab (the Time model’s mixColour), and the bar is painted with 33 of them and each stop’s own, more where two stops stand near, so the browser’s own mixing in sRGB has only short stretches left to it. A consumer whose renderer reads a sequence otherwise passes `sample`, and the bar shows what renders.',
    'Adding never changes the picture: a press on the bar adds a stop of the colour the bar shows there (addStop) and drags it on in the same press; a finger taps to add; a press just over a stop chooses that stop. Full (`max`) or with no room there or beside it, nothing is added and the reason is said.',
    'Moving: a stop dragged (3 px of slop, 8 for a finger) stays between its neighbours (the order never changes); the ends stay at 0 and 1. ⌥ ← → moves the stop by 0.01 (⇧ 0.1). onInput at most once a frame, one onCommit on release (label messages.colour.moveStop); Esc cancels, and onCancel gives the sequence it began from.',
    'Taking away: ⌫, the edit row’s Remove, or a drag 32 px under the lane (60 under a finger) and release; never below two stops, and it says so; one commit. With an end taken away, the rest is stretched to run the whole way again.',
    'Recolouring: the chosen stop’s colour is a bare ColourValue (the picker), one commit per gesture; a named colour links the stop (its id third in the tuple); any other change unlinks it. In a loop (closes) the first and last are one colour: changing either changes both.',
    'The menu: Add a colour (in the widest stretch), Spread evenly (evenStops), Reverse the order, Fewer colours (past 8: to half, the shape kept as closely as fewerStops can), a separator, Copy as CSS (stopsToCSS), Paste colours (a CSS gradient, an SVG one or a list of codes; a text with no two colours changes nothing and says so). Each is one commit or one copy; `menu` puts your own lines in their place.',
    'Lights’ renderSequence(sequence) is filled by Stops: its value is the sequence as it is (a tuple of place and colour is a ColourStop), its inputs set the lights’ sequence, and its commit is recorded as a commit of the whole LightsValue (the example); Lights draws no opacity, so alpha is false. Given the lights’ tones as `ticks`, Stops takes the place of Lights’ own bar.',
    'Never: a stop that passes its neighbour; a sequence mixed in sRGB by default; a band in the bar from too few samples; the browser’s colour picker for a stop.',
  ],
  states: [
    { state: 'rest', shows: 'The bar painted smooth, stops as swatches under it, the chosen one ringed with its edit row.' },
    { state: 'hover', shows: 'Over the bar the cursor that adds (the refused one once it is full); over a stop the open hand, and its colour and place in a tooltip after 350 ms.' },
    { state: 'pressed', shows: 'A mouse’s press chooses a stop, or adds one on the bar and holds it; under a finger both come with the tap.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring round the focused stop; the lane has one tab stop (roving).' },
    { state: 'dragging', shows: 'The stop under the pointer, the bar repainting at once, its place in an accent tag over the bar; off the lane: faded, with the bin.' },
    { state: 'linked', shows: 'A stop that follows a named colour wears the accent ring; its edit row’s field says the name.' },
    { state: 'mixed', shows: 'Several sequences chosen that differ: the bar empty with “Mixed”, no stops; a colour added, or colours pasted from the menu, set them all.' },
    { state: 'disabled', shows: 'At 40%, the bar shows and nothing changes; a reason given as words in a tooltip (under a finger, under the part).' },
    { state: 'loading', shows: 'A still bar of its own size that breathes once in 1.6 s.' },
  ],
  keys: [
    { keys: '← →', does: 'The stop before or after, which is chosen.' },
    { keys: 'Home', does: 'The first stop.' },
    { keys: 'End', does: 'The last stop.' },
    { keys: '⌥ ← →', does: 'Move the stop by 0.01 (⇧ 0.1), never past its neighbours; a held key is one commit. The ends stay.' },
    { keys: '⌫', does: 'Take the chosen stop away (never below two).' },
    { keys: '↵', does: 'Open the chosen stop’s colour (its picker).' },
    { keys: 'I', does: 'Pick the chosen stop’s colour from the screen.' },
    { keys: 'Esc', does: 'During a drag, or with a key held: cancel it.' },
    { keys: '⇧ F10', does: 'The menu.' },
  ],
  pointer: [
    'Press the bar: a stop of the colour shown there, held to drag on; just over a stop, that stop is chosen.',
    'Drag a stop: move it between its neighbours; drag it 32 px under the lane, or off the bar over it, and release: taken away.',
    'Press a stop: choose it (its edit row shows). Double-click a stop: its picker.',
    'Right click the bar or a stop: the menu, never the browser’s.',
  ],
  touch: [
    'The same part in its place: the bar 32 px tall, the stops 28 px seen and 44 to hit under it, so the finger never covers the colour it moves.',
    'A tap on a stop chooses it, a drag moves the one under the finger, and one pulled 60 px down is taken away on release. A tap on the bar adds a stop there. The chosen stop’s colour opens the picker’s sheet, and the page scrolls so that the bar stands over it.',
    'A long press on the bar or a stop: the menu.',
    'Nothing starts in the outer 16 px of the screen.',
  ],
  a11y: {
    role: 'A group named by `label` holding a listbox of stops (aria-orientation horizontal, one tab stop), each an option; the edit row, a group named “Colour 2”; the menu button.',
    name: 'A stop messages.colour.stop(n, count, colour, at): “Colour 2 of 3: Lagoon, #3CB4C8, at 50%”.',
    says: 'After each commit its label and what it left (“Move colour, 2 of 3 at 46%”); a change of the whole “Reverse the order, 3 colours”; a stop taken away “Colour 2 taken away. Undo Remove colour brings it back”; why nothing was added or taken away.',
    notes: [
      'Every pointer change has a key: add (the menu’s Add a colour), move (⌥ ← →), recolour (↵), remove (⌫).',
      'Mixed, the group is described as “Mixed” and holds no listbox.',
    ],
  },
  tokens: [
    '--pu-line',
    '--pu-ink-1',
    '--pu-accent',
    '--pu-focus-ring',
    '--pu-radius-lg',
    '--pu-swatch-edge',
    '--pu-type-sm',
    '--pu-stops-bar',
    '--pu-stops-lane',
    '--pu-stops-stop',
    '--pu-stops-off',
    '--pu-stops-place',
    '--pu-stops-inset',
    '--pu-stops-room',
    '--pu-stops-paint',
    '--pu-stops-at',
    '--pu-stops-away',
    '--pu-stops-hit',
  ],
  doDont: [
    { do: 'Mix in OKLab and paint the bar finely: smooth by default.', dont: 'Paint the bar with the stops as CSS stops: the browser mixes in sRGB and a grey middle shows.' },
    { do: 'Pass sample when your renderer reads sequences otherwise, so the bar shows what renders.', dont: 'Let the bar show one gradient and the picture another.' },
    { do: 'Fill Lights’ renderSequence with Stops and record its commits as commits of the lights.', dont: 'Keep the sequence’s history apart from the lights’.' },
  ],
  size: 82193,
};
