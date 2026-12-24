import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'LookStates',
  family: 'labels',
  release: '0.5',
  entry: '/draft',
  exports: [
    'lookIn',
    'lookStatesCss',
    'readLookStates',
    'LookState',
    'LookChange',
    'LookStates',
  ],
  purpose: 'A look in its states, as plain data: the look at rest, and what of it is otherwise under the pointer, pressed and off. A state holds only what differs, and the rest of it follows the look at rest, whatever that becomes. It is read from JSON, taken in one state as a whole look, and written as the rules of a page.',
  anatomy: [
    { part: 'rest', measure: 'A whole look: see Look' },
    { part: 'hover, press, off', measure: 'Each left out, or some of: fills, border (null: none), corners (pill or a radius in ems), ink (the words’ colour, and the icon’s where it is the same) and shadows' },
  ],
  api: `// LabelLook: see Look.
// LookColour: see Look.
// LookFault: see Look.
// LookFill: see Look.
// LookLine: see Look.
// LookShadow: see Look.

/** The whole look in one state: rest, with what that state has of its own. */
export function lookIn(states: LookStates, state: LookState): LabelLook;

/**
 * The look and its states as rules a page can paste, on a class of its own (lookCss, then a rule for each state that has
 * something of its own). A state answers by itself, as every plate does, until it has a fill of its own.
 */
export function lookStatesCss(states: LookStates, ground: LookColour, className?: string): string;

/**
 * A look's states from what somebody pasted (its JSON as text) or stored (the object), each field checked as readLook checks a
 * look's; or what is wrong. A look alone is read too, as one with nothing of its own in any state.
 */
export function readLookStates(given: unknown): {
  states: LookStates;
  fault?: undefined;
} | {
  states: null;
  fault: LookFault;
};

export type LookState = 'rest' | 'hover' | 'press' | 'off';

/** What a state has of its own. A field that is left out follows rest. */
export type LookChange = {
  fills?: readonly LookFill[];
  /** null: none, where rest has one. */
  border?: LookLine | null;
  /** Of a look that is a circle this is not read: a circle stays one. */
  corners?: 'pill' | number;
  /** The words' colour, and the icon's where at rest it is the words' own. */
  ink?: LookColour;
  shadows?: readonly LookShadow[];
};

/** \`rest\` is the whole look; a state left out has nothing of its own. */
export type LookStates = {
  rest: LabelLook;
  hover?: LookChange;
  press?: LookChange;
  off?: LookChange;
};`,
  example: `const button: LookStates = {
  rest: PLAIN_LOOKS[0].look,
  hover: { ink: '#FFE9A8' },
  press: { shadows: [] },
};

const pressed = lookIn(button, 'press');
const css = lookStatesCss(button, '#FFFFFF', 'try-it');
const { states, fault } = readLookStates(localStorage.getItem('button'));`,
  contract: [
    'A state holds only what differs. A field it does not hold is read from rest each time, so a change at rest is seen in every state that has not its own.',
    'What would move the words is not among a state’s fields: their size, weight and tracking, and the room round them, are those of rest.',
    'A look that is a circle is one in every state.',
    'readLookStates reads the JSON as text or the object, and a look alone as one with nothing of its own in any state. It never throws; its fault is readLook’s, with the state before the field (“hover.fills.0.opacity”). A state with nothing of its own is not kept.',
    'Label and Plate take it as their `look`, and draw the state they are in with nothing written on the page.',
    'lookStatesCss is for a page without them: it is lookCss with a rule after it for each state that has something of its own, holding that alone. A state without a fill of its own answers as every plate does (lighter or darker under the pointer, more so pressed, dimmed when off); one with a fill shows that fill as it is.',
    'Never: a value of the state under the pointer left on it when it is pressed, unless the pressed state has the same one of its own.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None: it is data.' },
  ],
  pointer: [
    'None of its own: it is data.',
  ],
  touch: [
    'Nothing is hovered under a finger, in Label and in the rules it writes (hover: hover): a tap shows the pressed state while it is held, and then the look at rest.',
  ],
  a11y: {
    role: 'None: data.',
    name: 'None of its own.',
    says: 'Nothing; ask readable for each state (readable(lookIn(states, "hover"), ground)).',
    notes: [
      'A state is seen and not heard: say off with disabled or aria-disabled, which is also what the rules go by.',
    ],
  },
  tokens: [],
  doDont: [
    { do: 'Keep in a state what differs, and let the rest follow.', dont: 'Copy the whole look into each state: a change at rest then has to be made four times.' },
    { do: 'Check each state’s words on their ground.', dont: 'Take a state for readable since rest is.' },
  ],
  size: 8463,
};
