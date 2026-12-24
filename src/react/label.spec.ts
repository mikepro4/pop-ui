import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Label',
  family: 'labels',
  release: '0.5',
  entry: '/draft',
  exports: [
    'Label',
    'LabelBase',
    'LabelProps',
    'iconByName',
  ],
  purpose: 'Words and an icon on a plate: a tag or a status when it only says something, a real button when it does something, a real link when it goes somewhere. Its states are worked out from its look, and its words stand in the middle. The interface’s own quiet buttons stay Button and IconButton; a Label is for words that carry a brand’s look.',
  anatomy: [
    { part: 'Plate', measure: 'The look’s room round the content (`padX` and `padY`, in ems of the words); a circle as tall as wide: the content and the room across, at least 1.2 em plus twice the room down' },
    { part: 'Words', measure: 'The look’s size, line-height 1.2, one line, never wrapped; longer words widen the plate' },
    { part: 'Icon', measure: 'Before or after the words, at the look’s own size and gap (in ems), in its own colour; centred with the words as one. A gap of 0 is none: a drawing often has room of its own round it', note: 'Drawn by `iconFor` (iconByName draws POP UI’s own); left out without it' },
    { part: 'Dot', measure: '0.38 em, the look’s gap from the words, which it touches at 0, hanging off them outside the flow; the room each side is at least the dot, its gap and 0.62 em, so the words keep the middle' },
    { part: 'Busy', measure: 'A ring of 1 em, 0.12 em thick, in the middle, a light going round it; the words at 0, the width held' },
    { part: 'Focus', measure: 'An even 1.5 px outline, 2 px outside the plate and its ring; the theme’s accent, or by `ground`: #8F7DFF on a dark one, #5B45E0 on a light one' },
    { part: 'Target', measure: 'As a button or a link, at least the scope’s target (20 px compact, 32 comfortable, 44 under touch): an invisible box centred on the plate, out of the flow; the drawn plate keeps its size' },
  ],
  api: `import type { HTMLAttributes, JSX, MouseEvent as ReactMouseEvent, ReactNode, Ref } from 'react';
// LabelLook, LookColour: see Look.
// LookStates: see LookStates.

export function Label(props: LabelProps): JSX.Element;

export type LabelBase = Omit<HTMLAttributes<HTMLElement>, 'children' | 'onClick'> & {
  /** One look, or a look with its states: a button or a link then shows each of them as it is in it. */
  look: LabelLook | LookStates;
  /** The words: one line, never cut. */
  children: string;
  /** The colour it sits on, against which its states are worked out. Default the theme's. */
  ground?: LookColour;
  /** Draws the icon the look names. \`iconByName\` draws POP UI's own; without one a look's icon is left out. */
  iconFor?: (name: string) => ReactNode;
};

export type LabelProps = LabelBase & ({
  onClick?: undefined;
  href?: undefined;
  ref?: Ref<HTMLSpanElement>;
} | {
  onClick: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  href?: undefined;
  /** Default button. */
  type?: 'button' | 'submit';
  /** true, or the reason as words (then focusable, and said). */
  disabled?: boolean | string;
  /** Keeps its width, takes no press, stays focusable, says it is busy. */
  loading?: boolean;
  ref?: Ref<HTMLButtonElement>;
} | {
  href: string;
  onClick?: undefined;
  target?: string;
  rel?: string;
  disabled?: boolean | string;
  ref?: Ref<HTMLAnchorElement>;
});

/** The icon of that name, or null when there is none. */
export function iconByName(name: string): ReactNode;`,
  contract: [
    'Given a look with its states (LookStates), a button or a link shows each as it is in it: under the pointer, pressed, off. A state with no fill of its own answers by itself, as with one look. The keyboard’s focus is the outline in both.',
    'Without onClick or href it is a span: it says something and takes no press, no focus and no hover.',
    'With onClick it is a native button (type button unless asked): ↵ and Space press it; with href a native link, which ↵ follows.',
    'Hover is one step of light on a dark fill (white, at least 8%) or of shade on a light one (black, at least 6%), grown up to two and a half times until it is seen, eased in 140 ms; pressed is a further step (at least 14% or 10.5%) and a give to 0.97 in 90 ms, none under touch. Where a press would leave the words too hard to read, both go the other way. Neither moves the layout.',
    'Focus from the keyboard is an even 1.5 px outline outside the ring. Off is 40% with no hover: disabled={true} is a native disabled button, out of the way of ⇥; with a reason it stays focusable and says it; a link that is off has no address. `loading`, a button’s alone, holds the width, shows the ring and takes no press.',
    'The words stand in the middle: equal room both sides; an icon is centred with the words as one; a dot hangs off the words and room is made for it on both sides.',
    'Longer words widen the plate; they never wrap and are never cut.',
    'Never: two looks for one state; a state written per look; a label that is pressable without being a button or a link.',
  ],
  states: [
    { state: 'rest', shows: 'The look as it is.' },
    { state: 'hover', shows: 'One step of light (white, at least 8%) or of shade (black, at least 6%) laid over the fills in 140 ms.' },
    { state: 'pressed', shows: 'A further step (at least 14% or 10.5%) and a give to 0.97 in 90 ms; the layout box does not move.' },
    { state: 'focus', shows: 'An even 1.5 px outline outside the plate and its ring.' },
    { state: 'disabled', shows: 'At 40%, no hover, the cursor not-allowed; the reason in its tooltip and its description.' },
    { state: 'loading', shows: 'The words and icon at 0, a ring in the middle with a light going round it in 0.7 s; the width held.' },
  ],
  keys: [
    { keys: '↵', does: 'Press it, when it is a button or a link.' },
    { keys: 'Space', does: 'Press it, when it is a button.' },
    { keys: '⇥', does: 'To it and on, when it is a button or a link; a span is not a stop.' },
  ],
  pointer: [
    'Press: onClick once; a press that slides off before release runs nothing.',
    'Right click: no menu of its own.',
  ],
  touch: [
    'The same component; as a button or a link its target grows to 44 px while the drawn plate keeps its size.',
    'A finger hovers nothing: held, it shows the pressed state, and let go, the look at rest.',
    'Nothing needs hover: a reason for being off is in its description.',
  ],
  a11y: {
    role: 'A span (text), a button (the APG Button pattern) or a link, by what it does.',
    name: 'Its words, and “Loading” after them while it loads; the icon and the dot are aria-hidden.',
    says: 'aria-busy while it loads, aria-disabled when it is off with a reason, and that reason as its description. A span says its words.',
    notes: [
      'Forced colours: ButtonText on ButtonFace with a 1 px line, the glass and the ring away.',
      'Reduced motion: no give on press, and the ring’s light goes round slower.',
    ],
  },
  tokens: [
    '--pu-accent',
    '--pu-focus-ring',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-press-scale',
    '--pu-target',
  ],
  doDont: [
    { do: 'Use a Label for words that carry a brand’s look: a hero’s call, an announcement, a status, a plan.', dont: 'Replace the interface’s own Button and IconButton with Labels: a tool’s chrome stays quiet.' },
    { do: 'Give it onClick or href when it does something.', dont: 'Put a click handler on a span label.' },
    { do: 'Keep the words in the middle; let a dot hang off them.', dont: 'Keep room on one side for a dot or a count.' },
  ],
  size: 20042,
};
