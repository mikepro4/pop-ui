import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'PresenceCursors',
  family: 'canvas',
  release: '0.3',
  entry: '/draft',
  exports: [
    'PresenceCursors',
    'PresenceCursorsProps',
    'createPresencePlaces',
    'PresencePlaces',
    'PersonPlace',
  ],
  purpose: 'Other people’s pointers over a picture in a CanvasView, or over any box of a page: an arrow in the colour of each with the name under it, going smoothly from where it was told to be to where it is, however seldom that is told. Who is outside the view is a disc at its edge, on the way out to them.',
  anatomy: [
    { part: 'Arrow', measure: '13 px, in the person’s colour, rimmed in white with half a pixel of dark round that, its tip where the pointer is; one size at every zoom' },
    { part: 'Name', measure: 'A pill of the colour with 11 px words, 11 px right of the tip and 15 under it, at most 160 px wide; over the tip near the foot, and always 4 px inside the area' },
    { part: 'At the edge', measure: 'For somebody outside the view: their disc, 22 px, on a drop whose point shows the way out to them; its middle 19 px from the edge, 32 px from the next, a target of 32 px; under a finger that can press it 24, 48 and 44' },
    { part: 'Many at an edge', measure: 'Five along one side at the most, fewer where there is no room: the last then counts the others (“+7”)' },
  ],
  api: `import type { JSX } from 'react';
// Person: see Presence.

export function PresenceCursors(props: PresenceCursorsProps): JSX.Element;

export type PresenceCursorsProps = {
  people: readonly Person[];
  /** Whoever looks at this page, by their id: they have a pointer already, and none is drawn. */
  you?: string;
  /** Where each is: a \`createPresencePlaces()\`, told as often as you hear of it, for which nothing is drawn again; or a record by
   *  id, for what seldom moves. Inside a CanvasView in the units of the frame, elsewhere in the pixels of the box it stands in. */
  places: PresencePlaces | Readonly<Record<string, PersonPlace | null | undefined>>;
  /** Their names: always (default), while they move and for two seconds after, or never. */
  names?: 'always' | 'moving' | 'never';
  /** Whoever is outside the view is a disc at its edge, on the side where they are. Default true. */
  edges?: boolean;
  /** A press on a disc at the edge: go to where they are. For a hand alone: give the keyboard the same in a \`Presence\`. */
  onPick?(id: string): void;
};

export function createPresencePlaces(): PresencePlaces;

export type PresencePlaces = {
  /** Where somebody's pointer is now; null: nowhere here. */
  tell(id: string, at: PersonPlace | null): void;
  of(id: string): PersonPlace | null;
  /** Hears whom each telling is of. */
  listen(heard: (id: string) => void): () => void;
};

/** A place in the picture's units, or the box's pixels. */
export type PersonPlace = {
  x: number;
  y: number;
};`,
  contract: [
    'Inside a CanvasView a place is in the units of the frame, and the pointers go with the picture as the view moves; anywhere else it is in the pixels of the box they stand in, which has to be positioned.',
    'Give `places` a createPresencePlaces() and tell it each place as it comes, as often as you like: places.tell(id, { x, y }), or null for a pointer that is nowhere here. Nothing is drawn again for it: the places are written once a frame, and only those that changed. A record by id does for what seldom moves.',
    'Ten tellings a second are enough. Between two of them the pointer goes on, without a swing, about a tenth of a second behind a hand that moves; one told of for the first time stands there at once.',
    'A person who has no place has no pointer; `you` have none, for yours is under your hand.',
    '`names`: always; “moving”, while they move and for two seconds after, which is the one for many people at once; or never.',
    '`edges`: who is outside the view stands at its edge, where the line from its middle to them leaves it. While a pointer is on one of those discs they all hold still, and go on as it leaves, or once a finger has tapped it. onPick(id) is a press on one: bring the view there. The keyboard stays where it was. The rulers of a CanvasView are no place for them: they stand inside.',
    'They take no press but on those discs, and lie over what is chosen and its handles.',
    'Never: a place kept in React state thirty times a second; a pointer drawn for yourself; a name that stands outside the picture.',
  ],
  states: [
    { state: 'rest', shows: 'The arrow and its name; with names “moving”, the arrow alone after two seconds.' },
    { state: 'moving', shows: 'The arrow on its way to where it was last told to be, the name with it.' },
    { state: 'away', shows: 'Of a person with `away` the arrow at half its strength; the name, and the disc at the edge, on the dark ground of what lies over a picture, in a line of their colour.' },
    { state: 'outside', shows: 'No arrow: the disc at the edge, or one more in the count there.' },
    { state: 'hover', shows: 'Over a disc at the edge: its name in a tooltip, and all of them hold still.' },
  ],
  keys: [
    { keys: '—', does: 'None of its own: give the keyboard the same people in a Presence, whose onPick brings the view to them.' },
  ],
  pointer: [
    'A press goes through the arrows and the names to what is under them.',
    'Press a disc at the edge, with `onPick`: go to them.',
  ],
  touch: [
    'The same. The discs at the edge, where they can be pressed, stand 48 px apart, each 44 px to press: fewer of them have room along a side, and the last counts the others.',
  ],
  a11y: {
    role: 'None: it is unheard (aria-hidden), and nothing in it takes the keyboard.',
    name: 'None. Presence says who is here.',
    says: 'Nothing: a pointer that moves is no news.',
    notes: [
      'With less motion asked for each pointer stands where it was last told to be, and does not travel there.',
    ],
  },
  tokens: [
    '--pu-person-1',
    '--pu-person',
    '--pu-on-person',
    '--pu-person-way',
    '--pu-canvas-handle',
    '--pu-canvas-halo',
    '--pu-over-ground',
    '--pu-over-ink',
    '--pu-duration-fast',
  ],
  doDont: [
    { do: 'Tell a store the places (createPresencePlaces).', dont: 'Draw your editor again for each move of somebody’s hand.' },
    { do: 'Use names “moving” once there are more than eight or so.', dont: 'Cover the picture with names that stand still.' },
  ],
  size: 12257,
};
