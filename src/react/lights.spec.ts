import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Lights',
  family: 'picture',
  release: '0.1',
  entry: '/react',
  exports: [
    'Lights',
    'Light',
    'LightsValue',
    'LightsProps',
    'PictureMessages',
    'PICTURE_MESSAGES',
  ],
  purpose: 'The control for combined gradients: soft lights that add up, each moved, sized, turned and bent by handles on a picture of the frame, with the list of lights and the exact numbers of everything beside it, the whole arrangement zoomed, shifted and turned on the picture, and one commit a gesture, so one step of undo. It draws itself with PlainLights or with the consumer’s own renderer.',
  anatomy: [
    { part: 'Control', measure: 'Laid out by its own width (container queries): one column under 560 px, the picture beside the list and numbers past it; at 260 px and under the list drops its amounts', note: 'From a 240 px panel to popped out, no second design' },
    { part: 'Head', measure: '36 px: “Lights” (12 px weight 600), the reading (Sequence or Paint, two equal halves of a well of 148 px)' },
    { part: 'Tools', measure: 'IconButtons of 24 px, 2 apart: Add a light, Duplicate, Delete (danger tone); a divider; Mirror, Spread, Bend handles; a divider; the consumer’s own (actions)' },
    { part: 'Picture', measure: 'A Frame’s picture showing the frame and every light’s middle with room round them, on a grid of tenths so a small move does not change the scale; the frame’s outline 1 px white at 35%', note: 'It reaches half a frame past each edge at most: a light further out is a ring at the picture’s edge' },
    { part: 'A light on the picture', measure: 'Its outline where it has fallen to 0.61 (one radius), bends included: 1 px white at 55% (a shadow dashed, a light switched off or locked at 22%, the chosen in the accent at 1.5 px); its body a point handle of 12 px in its own colour, its number small beside it' },
    { part: 'Chosen light', measure: 'Two shape handles at its ends (length), two at its sides (width; or one bend handle in bend mode), a knob 30 px past its end (angle; touch 52); its outline at two radii dashed in the accent at 45%', note: 'A handle nearer the body than 24 px (touch 52) is not drawn: a light that small is sized by its numbers' },
    { part: 'Nothing chosen', measure: 'The arrangement’s outline dashed (1 px white at 50%), a shape handle at its corner (zoom) and a knob over its top (turn the whole)' },
    { part: 'Sequence', measure: 'Under the picture: the colour sequence as a bar of 8 px with each light’s tone ticked on it (6 px true circles, the chosen ringed)', note: 'Read as paint, the bar is not drawn; what `renderSequence` gives stands under it in both' },
    { part: 'List', measure: 'Rows of 26 px, straight (radius 0), a hairline border-top between every two; a 14 px swatch (a true circle), the name (64 px), the strength as a Value track, lock and eye IconButtons of 20 px; at most 226 px tall, then it scrolls' },
    { part: 'Numbers', measure: 'The chosen light: Across and Down, Length and Width, Angle, Strength, Bend and S-bend, its colour when read as paint. Nothing chosen: Zoom, Shift across and down, Turn, Edge, Ground when read as paint, then Shape (the arrangement’s width) folded under Advanced' },
    { part: 'Touch', measure: 'The picture at most 60% of the window’s height; handles 28 seen, 44 hit; the list a strip of 44 px chips with the swatch and the name, the rest in their menu; one value at a time on the Dial in a sheet' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// Commit: see useValue.
// Keyed: see Value.

export function Lights(props: LightsProps): JSX.Element;

/** A soft light: its middle, two radii and a turn in the arrangement's units, a strength (below 0 a shadow), two bends. */
export type Light = {
  /** Stable for the light's life: choosing, locks and keyed paths name a light by its id, so reordering keeps them. */
  id: string;
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** Degrees, clockwise on the screen, from the arrangement's x axis. */
  angle: number;
  strength: number;
  bend?: number;
  sBend?: number;
  /** Its colour when read as paint: #rgb, #rgba, #rrggbb, #rrggbbaa, rgb(), rgba(), hsl(), hsla(), transparent or a CSS
   *  name. An alpha is not drawn (a light's amount is its strength), so transparent is black. Anything else (currentcolor,
   *  oklch(), color()…) is drawn white and said once in development. */
  colour?: string;
  /** Switched off, it keeps its numbers and adds nothing. */
  on?: boolean;
};

export type LightsValue = {
  lights: readonly Light[];
  /** The whole arrangement: zoom, shift (x, y), turn in degrees, edge (2 soft as a blur, up to 8 firm), its width over its height. */
  zoom: number;
  x: number;
  y: number;
  turn: number;
  edge: number;
  aspect: number;
  /** Through a colour sequence (the field's tone picks a colour), or as paint (each light its own colour over the ground). */
  reading: 'sequence' | 'paint';
  /** Stops, each a place from 0 to 1 and a colour in the formats a light's colour takes (an alpha not drawn); a stop whose colour cannot be
   *  read is left out, and with none the sequence is the ground. */
  sequence: readonly (readonly [number, string])[];
  /** The colour under the lights when they are read as paint, in the same formats; opaque (an alpha is not drawn).
   *  Default (and when it cannot be read) black. */
  ground?: string;
};

export type LightsProps = {
  /** The picture's well breathes until your data or renderer is ready; everything that already works keeps working. */
  loading?: boolean;
  /** The value drawn. During a gesture, a value given that changes only what the gesture changes is read as your
   *  answer to it, and the next move goes on from the hand's place (see \`onCancel\`). */
  value: LightsValue;
  onInput(value: LightsValue, gesture: string): void;
  /**
   * Once, when a gesture ends; see \`ValueEvents.onCommit\`. By default the picture follows what you give it, at once.
   * Inside \`<HoldCommits>\`, a commit your store applies late while it gives nothing new is held: the picture and the
   * list draw it, the next gesture begins from it, and the old value given again meanwhile is not a change from
   * outside. Return \`false\` when you do not apply it.
   */
  onCommit(c: Commit<LightsValue>): void;
  /**
   * A gesture ended with no commit (Esc, a lost pointer, a second finger, an unmount): put back \`from\`, the value
   * before it. When the value you give changes from outside during a gesture (an undo, a key at the playhead, another
   * person), the gesture is cancelled too, and then \`from\` is the value you now give with what the gesture itself
   * changed put back as it was before it, so nothing of a cancelled gesture stays without a commit: do not restore an
   * earlier snapshot of your own over it. A cancelled pinch stays so until its fingers lift or its wheel rests.
   *
   * A value is read by its content: a copy of what the control sent, one that writes in a field's default (\`on: true\`,
   * \`bend: 0\`), or one that changes only what the gesture changes (rounded, clamped), is your answer and goes on; one
   * that changes anything else (the order of the lights too) is a change from outside, and in development a value like
   * that given right after an input is said once, by its paths. A consumer that rounds must round its commits as it
   * rounds its inputs.
   *
   * A change of yours to the very numbers the gesture is changing (an undo of the light in hand) is told from an
   * answer when it is no copy of anything the control sent and comes when no input waits for its answer (you have
   * answered the last one): the gesture goes on from your value, and its commit's \`from\` is that value, so with your
   * history it undoes to what you held, and the steps before it stay in reach. A consumer that never answers inputs
   * (it waits for the commit) always has an input waiting: such a change is taken for an answer, the hand holding the
   * light wins, and the commit's \`from\` is the value before the gesture.
   */
  onCancel?(from: LightsValue, gesture: string): void;
  /** Your renderer; default PlainLights. */
  picture?(value: LightsValue, size: {
    width: number;
    height: number;
  }): ReactNode;
  /** The frame's width over its height. Default 16 / 9. */
  ratio?: number;
  /** Most lights. Default 16. */
  max?: number;
  /** Lights the picture does not move (their handles hidden, their numbers still edited). */
  locked?: readonly string[];
  /** The list's lock button; without it no lock button is drawn. */
  onLock?(id: string, locked: boolean): void;
  /** The selected lights' ids. */
  selected?: readonly string[];
  defaultSelected?: readonly string[];
  onSelect?(ids: string[]): void;
  /** An id for a light added or duplicated. Default crypto.randomUUID(). */
  newId?(): string;
  /** Paths like "lights:<id>:rx" ("lights:l7:rx"), "zoom", "turn": a light's by its id, never its place in the list. */
  keyed?(path: string): Keyed;
  onKey?(path: string): void;
  /** The sequence's editor (the draft's Stops); without it the bar only shows. Given the lights' tones as its ticks, Stops
   *  takes the bar's place. */
  renderSequence?(sequence: LightsValue['sequence']): ReactNode;
  /** Your editor for a light's colour (a bare ColourValue fits); without it the swatch only shows. The ground's colour is asked for with the id "ground". */
  renderColour?(id: string, colour: string): ReactNode;
  /** Your own buttons at the end of the tools, after a divider. */
  actions?: ReactNode;
  /** Your own rows under the whole's numbers. */
  extra?: ReactNode;
  label?: string;
  ref?: Ref<HTMLDivElement>;
};

/** The picture family's words (messages.picture): the Frame's and its handles', Lights' names, commit labels, tools
 *  and menus, and PlainLights' name. */
export type PictureMessages = {
  lights: string;
  light: (n: number) => string;
  shadow: (n: number) => string;
  lightsCount: (n: number) => string;
  lightsChosen: (n: number) => string;
  sequence: string;
  paint: string;
  across: string;
  down: string;
  length: string;
  width: string;
  angle: string;
  strength: string;
  bend: string;
  sBend: string;
  edge: string;
  ground: string;
  shape: string;
  advanced: string;
  move: string;
  shift: string;
  zoom: string;
  turn: string;
  addLight: string;
  addLightHere: string;
  duplicate: string;
  delete: string;
  mirror: string;
  mirrorAll: string;
  spread: string;
  bendHandles: string;
  switchOff: string;
  switchOn: string;
  lock: string;
  unlock: string;
  chooseEvery: string;
  atMost: (max: number) => string;
  combined: string;
  /** A handle's role, said after its name: "Light 2, handle". */
  handle: string;
  /** A place said in words: "across 0.41, down 0.62". */
  place: (x: number, y: number) => string;
  /** Said of a handle or a light that is chosen. */
  chosen: string;
  /** The words a light's colour and the reading's row are named by. */
  colour: string;
  reading: string;
  /** The commit of a light moved up or down the list. */
  order: string;
  /** The whole's shift, as two rows. */
  shiftAcross: string;
  shiftDown: string;
  /** The heading of the whole's numbers when no light is chosen. */
  arrangement: string;
  /** Why Delete is off with one light left, and why Spread is off with fewer than three. */
  lastLight: string;
  spreadNeeds: string;
  /** A commit said with what it changed: "Length, Light 2". */
  didTo: (label: string, what: string) => string;
  /** PlainLights' name when none is given: what it draws. */
  drawn: (lights: number, reading: 'sequence' | 'paint') => string;
  /** Why a tool leaves a light alone: it is locked. */
  locked: string;
};

export const PICTURE_MESSAGES: PictureMessages;`,
  example: `function Ground({ start }: { start: LightsValue }) {
  const [value, setValue] = useState(start);
  const history = useHistory({ keys: true });
  return (
    <Lights value={value} onInput={(v) => setValue(v)} onCancel={(from) => setValue(from)}
      onCommit={(c) => { setValue(c.value); history.record(c, setValue); }} />
  );
}`,
  contract: [
    'Places are the arrangement’s: a light’s x runs from 0 to aspect and y from 0 to 1 in heights of the arrangement; the arrangement covers the frame (scaled by the greater of ratio ÷ aspect and 1, times zoom), turned by turn about its middle and shifted by x and y. The picture and PlainLights read the same geometry.',
    'Every gesture is input and one commit of the whole value: a handle’s drag (Move, Length, Width, Angle, Bend; the whole’s Shift, Zoom, Turn), a number’s change, a list’s line, a tool. onInput(value, gesture) at most once a frame while it goes on (a switch, a menu’s line and a tool give only the commit); onCommit({ value, from, gesture, label }) once, its label the words Undo shows (messages.picture); onCancel(from, gesture) on Esc, a lost pointer, a second finger, or an end where it began.',
    'Choosing: a press on a light’s body chooses it (⇧ adds); a press on the empty picture chooses none and a mouse’s drag there shifts the whole; a double press on the empty picture adds a light there (rx 0.3, ry 0.18, strength 0.6) and chooses it. Past `max` nothing is added, and it says so.',
    'With a light chosen: its ends set the length (⌥ about the other end), its sides the width, the bend handle, drawn for the sides’ while Bend handles is on, the bend (⌥ into an S), the knob its angle (⇧ in 15°). Several chosen: dragging one body moves them all; their numbers say Mixed where they differ and a typed number sets them all.',
    'Nothing chosen: the corner zooms the whole (0.3 to 3), the knob turns it (⇧ in 15°); a pinch or ⌘ with the wheel zooms it about its middle (one commit, 180 ms after the last event); two fingers on the glass move it, and their turn is ignored. A plain wheel scrolls the page. The shift stops only once the frame’s middle has left the arrangement and the arrangement’s has left the frame.',
    'The tools: Add a light, Duplicate (⌘ D, the copies 0.06 down and across, then chosen), Delete (⌫, never the last light), Mirror (across the arrangement’s middle: x, angle and S-bend turned over; every light when none is chosen), Spread (three or more: evenly between the first and the last of the list), each one commit; Bend handles (the side handle bends) changes no value. A locked light is left alone by them all.',
    'The list orders the lights (⌥ ↑ ↓, one commit) and switches them off and on (on, one commit). Its lock button calls onLock(id, locked): whether a light is locked is the consumer’s state, not a value of the lights, so it is never a commit.',
    'Numbers are ValueRows with keys (`keyed` and `onKey` with paths) for the whole and for one light; several chosen have none. The numbers and the handles always read the same values.',
    'A drag is drawn from the control’s own copy outside React (handles, outlines and numbers moved by style); onInput is called at most once an animation frame, so a consumer that renders its picture on onInput renders at most once a frame and one that waits for onCommit renders nothing during the drag.',
    'Every light is named by its id: selected, locked, renderColour and the keyed paths (“lights:l7:rx”) all speak in ids, so a light moved up the list (⌥ ↑ ↓) keeps its keys, its lock and its choosing; a light added or duplicated takes newId(). Its place in the list gives its number, “Light 2”, and the order Spread takes; the picture does not depend on it.',
    'Never: brings an engine, a look or a preset; holds its own history (the commits are the consumer’s); sizes itself by a prop.',
  ],
  states: [
    { state: 'rest', shows: 'The picture with each light’s outline and body, the sequence with its ticks, the list, the whole’s numbers.' },
    { state: 'hover', shows: 'A handle ×1.2, and its name and value after 350 ms; a list row one step of fill.' },
    { state: 'pressed', shows: 'A body pressed chooses its light at once (its outline in the accent, its handles shown).' },
    { state: 'focus', shows: 'A focused handle or list row with an even 1.5 px accent ring.' },
    { state: 'dragging', shows: 'The handle under the pointer, PlainLights and the numbers following at once, a picture of your own as you apply onInput; the plane held still so the light stays under the pointer.' },
    { state: 'mixed', shows: 'Several lights chosen: their numbers say Mixed where they differ; the heading over them “3 lights”.' },
    { state: 'keyed', shows: 'A number keyed here: its row’s diamond filled and its name in the key colour.' },
    { state: 'between', shows: 'A number keyed elsewhere: the diamond with its dot; the value at the playhead.' },
    { state: 'disabled', shows: 'No light is disabled, but one may be locked: its outline at 22%, no handles, its row’s lock on; its numbers still edit. A tool with nothing to do is off, its reason in its tooltip where there is one to say.' },
    { state: 'loading', shows: 'The picture’s well breathes once in 1.6 s while the renderer starts; handles and numbers work.' },
  ],
  keys: [
    { keys: '← →', does: 'On a light’s body: across by 0.01 (⇧ 0.1, ⌥ 0.001), every chosen light; a held key is one commit. On another handle: 0.01 of the picture. In a list row: the name, the strength, the lock, the eye.' },
    { keys: '↑ ↓', does: 'On a light’s body: up and down. On a list row: the light before or after.' },
    { keys: 'Home', does: 'In the list: the first light.' },
    { keys: 'End', does: 'In the list: the last light.' },
    { keys: 'Space', does: 'On a light’s body or its name in the list: choose it (⇧ adds, or takes it out).' },
    { keys: '↵', does: 'The same as Space.' },
    { keys: '⌥ ↑ ↓', does: 'On a light’s name in the list: move it up or down the order.' },
    { keys: '⌘ D', does: 'Duplicate the chosen lights.' },
    { keys: '⌫', does: 'Delete the chosen lights (never the last).' },
    { keys: '⌘ A', does: 'Choose every light.' },
    { keys: 'Esc', does: 'During a drag: cancel it. Otherwise: choose none (the whole’s handles show).' },
    { keys: 'K', does: 'With `onKey`: key the value whose row has the keyboard or the pointer.' },
    { keys: '⇧ F10', does: 'On a light’s body or its list row: its menu: Duplicate, Mirror, Switch off, Lock (with `onLock`), Delete.' },
  ],
  pointer: [
    'Press a light’s body: choose it (⇧ adds); drag: move every chosen light.',
    'Drag an end, a side, the bend handle or the knob of the chosen light: length (⌥ about the other end), width, bend (⌥ an S), angle (⇧ in 15°).',
    'Drag the empty picture: shift the whole; double press it: add a light there.',
    'Nothing chosen: the corner zooms the whole, the knob turns it.',
    'Pinch or ⌘ with the wheel over the picture: zoom the whole about its middle.',
    'Right click a light, or its row: its menu; the empty picture: Add a light here, Choose every light, Mirror all.',
  ],
  touch: [
    'Its touch form: the picture at most 60% of the window’s height, handles 28 px seen and 44 px to hit; the list a strip of chips of 44 px; one value at a time on the Dial in a sheet.',
    'A tap chooses a light, then one finger moves it; two fingers move and pinch the whole arrangement, never one light’s size, and their turn is ignored. Round the frame one finger scrolls the page.',
    'A long press on a light or its chip: its menu as a sheet of lines; on the empty picture: the picture’s. A double tap on the empty picture adds a light there.',
  ],
  a11y: {
    role: 'A group named by `label`, holding a radiogroup (the reading), a toolbar (the tools), a Frame (its handles sliders, Handles’ pattern), a grid of the lights (aria-multiselectable; each row’s cells its name, strength, lock and eye) and a group of the numbers (ValueRows), named by its heading.',
    name: '`label`, default “Lights”; a light’s body “Light 2, across 0.41, down 0.62” (“Shadow 2” below zero).',
    says: 'After each commit its label in a polite live region (“Length, Light 2”); several chosen: “2 lights chosen”; at the most: “At most 16 lights”.',
    notes: [
      'Everything a handle does, a number does: the picture is never the only way.',
      'The outlines and the sequence’s bar are hidden from a reader: each light is in the list.',
      'Reduced motion: nothing moves that is not dragged.',
    ],
  },
  tokens: [
    '--pu-ground-panel',
    '--pu-radius-asset',
    '--pu-line',
    '--pu-hairline',
    '--pu-accent',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-control-sm',
    '--pu-type-title',
    '--pu-handle-hit',
    '--pu-handle-dot',
    '--pu-frame-radius',
    '--pu-lights-outline',
    '--pu-lights-off',
    '--pu-lights-frame-line',
    '--pu-lights-row',
    '--pu-lights-list',
    '--pu-lights-whole',
    '--pu-lights-under',
    '--pu-lights-stage',
    '--pu-lights-name',
    '--pu-lights-amount',
    '--pu-lights-amount-least',
    '--pu-lights-bar',
    '--pu-lights-tick',
    '--pu-lights-picture-most',
    '--pu-lights-reading',
    '--pu-lights-swatch',
    '--pu-lights-toggle',
    '--pu-lights-list-flow',
    '--pu-lights-strip',
    '--pu-lights-ratio',
  ],
  doDont: [
    { do: 'Give the picture to PlainLights or your own renderer through picture.', dont: 'Put an engine inside the control.' },
    { do: 'Record each commit; keep looks, presets and variations in your own product.', dont: 'Expect the control to keep looks: it edits lights.' },
    { do: 'Let the layout follow the container, 240 px to popped out.', dont: 'Pass a width.' },
  ],
  size: 76113,
};
