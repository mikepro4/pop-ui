import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'PresenceSelections',
  family: 'canvas',
  release: '0.3',
  entry: '/draft',
  exports: [
    'PresenceSelections',
    'PresenceSelectionsProps',
  ],
  purpose: 'What other people have chosen on a picture, inside its CanvasView: a line round each thing in the person’s colour, and their name at the first of them. Several who have chosen one thing stand one round the other, and all of them round your own box.',
  anatomy: [
    { part: 'Line', measure: '1.5 px in the person’s colour just outside the thing, turned as it is, one size at every zoom' },
    { part: 'Several', measure: 'Each line 1 px out of the one inside it; round what you have chosen yourself, outside the line of your box' },
    { part: 'Name', measure: 'A small plate of the colour with 11 px words, standing on the first thing’s top line at its start, past the corner square of your own box where you have chosen it too; several side by side, 2 px apart; 4 px inside the area, and inside its rulers, while the thing is in view' },
  ],
  api: `import type { JSX } from 'react';
// Person: see Presence.
// Box: see Hit-test interface.

export function PresenceSelections(props: PresenceSelectionsProps): JSX.Element;

export type PresenceSelectionsProps = {
  people: readonly Person[];
  /** Whoever looks at this page, by their id: what they have chosen has its own box already, and nobody's line lies on that. */
  you?: string;
  /** What each has chosen: by the person's id, the ids of the things. */
  chosen: Readonly<Record<string, readonly string[] | undefined>>;
  /** Where a thing is, in the frame's units; null for one that is not there. The \`boxOf\` of a SelectionBox's \`hit\` is it. */
  boxOf(id: string): Box | null;
  /** Their names, each at the first thing they have chosen. Default true. */
  names?: boolean;
};`,
  contract: [
    '`chosen` has the ids of what each person has chosen, by the person’s id; `boxOf` says where a thing is, in the frame’s units: the `boxOf` of the `hit` you give a SelectionBox is it. A thing that is not there has no line.',
    'Give your own choice under your id, with `you`: it draws nothing, for the SelectionBox has your box, and the lines of the others keep clear of it.',
    'It is placed again in the same frame as the view or the things change, outside React.',
    'The lines take no press: what is under them is chosen as ever, and it may be chosen by several.',
    'Never: a thing locked because somebody has chosen it; a fill over the picture; handles on what is not yours.',
  ],
  states: [
    { state: 'rest', shows: 'The lines, and a name for each person who has chosen something.' },
    { state: 'mixed', shows: 'Several people on one thing: a line for each, the first person’s inside, and their names side by side.' },
    { state: 'outside', shows: 'A thing out of view: no name. One that is partly in view keeps its name inside the area.' },
    { state: 'empty', shows: 'Nothing chosen: nothing is drawn.' },
  ],
  keys: [
    { keys: '—', does: 'None: it only shows.' },
  ],
  pointer: [
    'A press goes through to the picture.',
  ],
  touch: [
    'The same, at the same sizes.',
  ],
  a11y: {
    role: 'None: it is unheard (aria-hidden).',
    name: 'None. Say in Presence what somebody is at (`doing`), or in your list of layers.',
    says: 'Nothing.',
    notes: [
      'Who it is stands beside the line in words: the colour alone never says it.',
      'Nothing of it animates.',
    ],
  },
  tokens: [
    '--pu-selection-handle',
    '--pu-person-1',
    '--pu-person',
    '--pu-on-person',
  ],
  doDont: [
    { do: 'Let two people choose the same thing, and settle what they do to it.', dont: 'Lock a thing as somebody presses it.' },
    { do: 'Give everybody’s choice, yours too.', dont: 'Leave yours out, and have a line lie on your own box.' },
  ],
  size: 2359,
};
