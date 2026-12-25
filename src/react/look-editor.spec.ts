import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'LookEditor',
  family: 'labels',
  release: '0.5',
  entry: '/draft',
  exports: [
    'LookEditor',
    'LookEditorProps',
    'LookGroup',
    'LookRow',
    'LOOKS_MESSAGES',
    'LooksMessages',
  ],
  purpose: 'One look made by hand in its states: at rest, under the pointer, pressed and off. The person’s own words stand on it at the top in the state that is chosen; under them its fill, border, corners, words and shadows. What a state has not of its own follows rest, and says so.',
  anatomy: [
    { part: 'Picture', measure: 'The words on the look, 120 px tall, scaled down as a whole to fit and never up; on `ground`, else on the ground the look was made for, else on the theme’s; held at the top of what scrolls' },
    { part: 'State', measure: 'Segmented across the whole width: At rest, Hover, Pressed, Off, each word whole from 264 px up, under a finger too; under it a line of which the room is kept' },
    { part: 'Group', measure: 'Fill, Border, Corners, Words, Shadows, parted by hairlines; the head has the name, “As at rest” or “Its own”, and with something of its own the button that gives it back' },
    { part: 'Rows', measure: 'Each group’s first choice across the whole width, then its values: ColourValue, Stops, ValueRow, Pair, Switch, ShadowList' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// LookState: see LookStates.
// LookStates: see LookStates.
// LabelLook: see Look.
// LookColour: see Look.
// LookPaint: see Look.
// LookShadow: see Look.
// LookColourRow: see ShadowList.
// LookRowSays: see ShadowList.
// ShadowListProps: see ShadowList.
// Controlled: see Value.
// ValueEvents: see useValue.

export function LookEditor(props: LookEditorProps): JSX.Element;

export type LookEditorProps = Controlled<LookStates> & ValueEvents<LookStates> & {
  /** Its name, and the label of a commit that has no better one. Default "Look". */
  label?: string;
  /** The words drawn on it: a person's own. Default "Button". */
  sample?: string;
  /** The colour it sits on. Default the ground the look was made for, else the theme's. */
  ground?: LookColour;
  /** Draws the icon the look names; without one it is left out. */
  iconFor?: (name: string) => ReactNode;
  /** The state that is shown and changed. Left out, the part keeps it, at rest to begin with. */
  state?: LookState;
  onStateChange?(state: LookState): void;
  /** The words on the look, over the values and held in sight as they scroll. false where your own picture shows it. Default true. */
  preview?: boolean;
  /** Your own picture of the look, drawn again as a gesture goes on, in the middle of the whole frame; nothing in it is
   *  pressed. Where it answers nothing, the words on the look. */
  picture?(look: LabelLook, state: LookState, sample: string): ReactNode;
  /** The fills you have, of 'none', 'solid' and the shapes of a gradient, 'linear', 'radial' and 'conic': the others are not
   *  offered. A fill of another kind is shown as it is, and kept until it is given one of yours. Default all of them. */
  fillKinds?: readonly ('none' | LookPaint['kind'])[];
  /** What you say of a row: its sentence, what stands after its value or under it, that it is mixed, or not to be changed.
   *  The sentence of a group's first choice (\`fill.kind\`) is on the group's name, that of a gradient's colours under them. */
  row?(row: LookRow, state: LookState): LookRowSays | undefined;
  /** Rows of your own between the groups: after the one named. */
  rowsAfter?(group: LookGroup, state: LookState): ReactNode;
  /** Your own control for a colour, but for a gradient's; where it answers nothing, the picker's field. */
  colour?(row: LookColourRow<LookRow | 'shadows.colour'>): ReactNode;
  /** Which row a gesture is made in, once, before anything else is told of it. */
  onRow?(row: LookRow, gesture: string, state: LookState): void;
  /** What the list of the shadows is given besides: its choice, its rows, the kinds you have, how strong one may be, whether
   *  one moves in time, whether it may go to another place. */
  shadows?: Pick<ShadowListProps, 'kinds' | 'most' | 'opacityMost' | 'chosen' | 'onChosen' | 'fresh' | 'keyed' | 'mayMove' | 'row' | 'rowsAfter' | 'onRow'>;
  /** true, or the reason as words. */
  disabled?: boolean | string;
  ref?: Ref<HTMLDivElement>;
};

/** The groups, in their order. */
export type LookGroup = 'fill' | 'border' | 'corners' | 'words' | 'shadows';

/** A row by its group and its own name. The shadows' rows are ShadowList's (\`shadows.row\`). */
export type LookRow = \`fill.\${'kind' | 'colour' | 'gradient' | 'angle' | 'centre' | 'stops' | 'opacity'}\` | \`border.\${'kind' | 'width' | 'paint' | 'colour' | 'gradient' | 'angle' | 'centre' | 'stops' | 'opacity'}\` | \`corners.\${'kind' | 'radius' | 'smooth'}\` | \`words.\${'colour' | 'size' | 'weight' | 'tracking' | 'caps' | 'room'}\`;

export const LOOKS_MESSAGES: LooksMessages;

export type LooksMessages = {
  /** Several of one kind are told apart by their number: "Outer 2". */
  numbered: (name: string, number: number) => string;
  /** The choice of a shadow's kind, and its three words, which are its name in the list too. */
  shadowKind: string;
  shadowKinds: Readonly<Record<LookShadow['kind'], string>>;
  /** The name of one that says no kind. */
  shadow: string;
  /** What is done to a shadow, as a commit is called; the first is the button's word too. */
  addShadow: string;
  removeShadow: string;
  duplicateShadow: string;
  hideShadow: string;
  showShadow: string;
  duplicate: string;
  /** The eye's names: of a shadow that is drawn, and of one that is not. */
  hide: (name: string) => string;
  show: (name: string) => string;
  noShadows: string;
  /** Why one is not taken away: it has a value that is not to be changed, for which no reason was given. */
  keptShadow: string;
  /** Why no more can be added. */
  mostShadows: (most: number) => string;
  /** The two numbers of how far it falls, and their letters. */
  offset: string;
  across: string;
  down: string;
  letters: Readonly<Record<'across' | 'down', string>>;
  blur: string;
  spread: string;
  colour: string;
  opacity: string;
  look: string;
  /** The words drawn on the look, where none are given. */
  sample: string;
  /** The choice of a state, and its four words. */
  state: string;
  states: Readonly<Record<LookState, string>>;
  /** What the picture shows, to a reader: "Look, pressed". */
  shown: (label: string, state: string) => string;
  /** Under the choice, in a state with no fill of its own: what the plate does by itself. */
  byItself: Readonly<Record<Exclude<LookState, 'rest'>, string>>;
  /** What a commit is called: the group, what was changed, and the state it is of when it is not rest. */
  changed: (group: string, what: string, state: string | null) => string;
  /** What was done to a shadow in a state, which says itself what it is: "Hide a shadow, hover". */
  doneIn: (what: string, state: string) => string;
  /** Beside a group's name, in a state: it has nothing of its own; and it has. */
  asAtRest: string;
  itsOwn: string;
  /** The button that takes away what a state has of its own: "Fill: as at rest". */
  followRest: (group: string) => string;
  groups: Readonly<Record<'fill' | 'border' | 'corners' | 'words' | 'shadows', string>>;
  /** The choice of what a fill or a border is made of. */
  paint: string;
  none: string;
  paints: Readonly<Record<'solid' | 'gradient', string>>;
  gradient: string;
  gradients: Readonly<Record<Exclude<LookPaint['kind'], 'solid'>, string>>;
  angle: string;
  centre: string;
  /** Fills under the one that is edited. */
  under: (count: number) => string;
  line: string;
  lines: Readonly<Record<'solid' | 'dashed', string>>;
  width: string;
  cornerKind: string;
  corners: Readonly<Record<'pill' | 'circle' | 'round', string>>;
  radius: string;
  smooth: string;
  /** In place of the corners' controls, in a state of a look that is a circle. */
  staysCircle: string;
  size: string;
  weight: string;
  tracking: string;
  caps: string;
  room: string;
  /** Under the words' colour, in a state. */
  sameWords: string;
};`,
  contract: [
    'The value is the look with its states (LookStates), whole. Each gesture, in whichever control, is many inputs and one commit of it; Esc gives onCancel, and commits nothing. Choosing a state is no change: it gives onStateChange alone.',
    'What is changed goes into the state that is shown. A field a state has not of its own is drawn as at rest and follows it; a group with one of its own says so, and its button gives that back in one commit, after which the keyboard is on the group’s first control.',
    'The state chosen is the one drawn. Until a state has a fill of its own it lifts, deepens or dims by itself, as every plate does; the line under the choice says so.',
    'What would move the words is set at rest alone: their size, weight, tracking and capitals, the room round them, and how the corners are drawn.',
    'Lengths are shown and typed in px at the words’ size, and kept in ems.',
    'Reset, in the menu of a value’s row or by a double-click on its name, is one commit in the state that is shown: the middle for a gradient’s centre (50% and 50%), 1.1 by 0.6 em for the words’ room, the first shape you have for a gradient, one colour for a border’s paint, smooth corners, and no capitals. It is off where the value is there already, and where it would take away one that is not to be changed. A group’s first choice has none: in a state its group is given back to rest.',
    '`fillKinds` names the fills you have (none, one colour, and each shape of a gradient), and the others are not offered. A fill that is of another already is shown among them and kept until it is given one of yours. With no more than one to choose there is no choice. A gradient begins as the first of its shapes you have. The border keeps all of its own.',
    'What a look has that is not set here is kept as it is: a ring, glass, light, an icon, and the fills under the top one, of which it says how many there are.',
    'During a gesture the picture alone is drawn again by the part itself.',
    '`row` says of a row, by its name (“fill.opacity”) and the state, that it is `mixed`, or `disabled` and why. A disabled value is not lost by another act: a choice that would take it away (no border, a pill) is off for the same reason, and its group is not given back to rest, also where its row is not drawn (the shape of a gradient, with one shape to choose). It still follows rest. `onRow` tells which row was set: a mixed one may change nothing.',
    '`about`, in what `row` says, is a row’s sentence, shown as any ValueRow shows its own. A group’s first choice shows no name: its sentence (“fill.kind”) is on the group’s name, under it for a finger, and describes the group. That of a gradient’s colours (“fill.stops”) is written under them, and describes them.',
  ],
  states: [
    { state: 'rest', shows: 'The look at rest; its groups say nothing of what follows.' },
    { state: 'hover', shows: 'Each control’s own.' },
    { state: 'following', shows: 'In another state, a group with nothing of its own: “As at rest” beside its name.' },
    { state: 'own', shows: '“Its own”, and the button that gives it back.' },
    { state: 'focus', shows: 'Each control’s own even accent ring.' },
    { state: 'disabled', shows: 'Its states can be looked at and no value changed; a reason in words stands at the foot.' },
  ],
  keys: [
    { keys: '← →', does: 'On the choice of a state: the one before or after.' },
    { keys: '⇥', does: 'From the choice of a state through the groups, control by control.' },
    { keys: 'Esc', does: 'During a gesture: put the look back as it was before it.' },
  ],
  pointer: [
    'Drag the name of a value, or type in its field: that value. Double-click its name: its default. Press a colour: its picker.',
    'The picture does not answer the pointer: the state it shows is the one chosen.',
  ],
  touch: [
    'A tap on a value’s row opens its Dial in a sheet, on a colour its picker; the picture stays in sight over them (dimmed with the page under a Dial).',
  ],
  a11y: {
    role: 'A group named by `label`: the picture an img, the choice of a state a radiogroup, and each group of values a group.',
    name: 'The picture “Look, pressed”; a group its name and, in a state, whether it follows: “Fill, As at rest”; the button that gives it back “Fill: as at rest”.',
    says: 'Each control’s own; the reset of a pair, a choice or a switch, “Centre reset”, as a number’s does.',
    notes: [
      'It does not judge the words: ask readable for each state, on the ground the look will sit on, and say it beside the editor.',
      'Its words are LOOKS_MESSAGES, replaced through MessagesProvider’s `looks`.',
    ],
  },
  tokens: [
    '--pu-lookeditor-picture',
    '--pu-ground-panel',
    '--pu-ground-sheet',
    '--pu-ground-sunken',
    '--pu-radius-asset',
    '--pu-hairline',
    '--pu-line',
    '--pu-row-inset',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-font-label',
  ],
  doDont: [
    { do: 'Give the person’s own words as `sample`, and the ground they will stand on.', dont: 'Judge a button for a white page on the panel’s dark ground.' },
    { do: 'Change in a state the one thing that tells it apart.', dont: 'Set every group of every state.' },
    { do: 'Write the commits into your own history, one step each.', dont: 'Keep the inputs: they are drawn, not kept.' },
  ],
  size: 110850,
};
